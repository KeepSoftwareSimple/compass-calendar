import { Logger } from "@core/logger/winston.logger";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { renderPlainEmail } from "@backend/email/email-layout";
import { buildEmailProvider } from "@backend/email/providers/email.client";
import { type XOAuth1Keys, xOAuth1Header } from "@backend/landing/x-oauth1";

const logger = Logger("app:x-mentions");

/**
 * Posts on X that mention the Compass account, for the homepage's live posts
 * mystery. One poll every two minutes asks only for posts newer than the last
 * one seen, so X bills each post once (owned reads, $0.001 each). Visitors
 * read the cache and never cause a call to X.
 *
 * Spending guard: every post read is counted per calendar month in Mongo.
 * Fetching stops before X_MONTHLY_POST_CAP (default 5,000 posts, $5), and the
 * owner is emailed at half the cap and at the cap.
 */
export const X_MENTIONS_POLL_MS = 2 * 60_000;
const BACKOFF_MS = 15 * 60_000;
export const X_MENTIONS_PAGE = 20;
const KEEP_POSTS = 30;
const ALERT_SHARES = [0.5, 1];

export interface XMentionPost {
  id: string;
  text: string;
  createdAt: string;
}

let posts: XMentionPost[] = [];
let sinceId: string | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let pausedUntil = 0;

export function xMentionKeys(): XOAuth1Keys | undefined {
  const {
    X_API_KEY: apiKey,
    X_API_SECRET: apiSecret,
    X_ACCESS_TOKEN: accessToken,
    X_ACCESS_TOKEN_SECRET: accessTokenSecret,
  } = CONFIG;
  if (!apiKey || !apiSecret || !accessToken || !accessTokenSecret) return;
  return { apiKey, apiSecret, accessToken, accessTokenSecret };
}

/** An OAuth 1.0a access token starts with the id of the account it acts as. */
export function xAccountId(accessToken: string): string | undefined {
  return /^(\d+)-/.exec(accessToken)?.[1];
}

export function isXMentionsEnabled(): boolean {
  return Boolean(xMentionKeys());
}

export function cachedXMentions(): XMentionPost[] {
  return posts;
}

export function resetXMentionsForTests(): void {
  posts = [];
  sinceId = undefined;
  pausedUntil = 0;
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
}

const monthKey = (now: Date) =>
  `xMentionReads:${now.toISOString().slice(0, 7)}` as const;

export interface XMentionsAlert {
  subject: string;
  paragraphs: string[];
}

async function emailAlert({ subject, paragraphs }: XMentionsAlert) {
  if (!CONFIG.X_ALERT_EMAIL || CONFIG.EMAIL_PROVIDER !== "resend") return;
  await buildEmailProvider(CONFIG).send({
    idempotencyKey: `${subject}:${new Date().toISOString().slice(0, 7)}`,
    to: CONFIG.X_ALERT_EMAIL,
    headers: {},
    ...renderPlainEmail({ subject, paragraphs }),
  });
}

let sendAlert: (alert: XMentionsAlert) => Promise<void> = emailAlert;
export function setXMentionsAlertForTests(
  send: (alert: XMentionsAlert) => Promise<void>,
): void {
  sendAlert = send;
}

async function alertOwner(spent: number, cap: number): Promise<void> {
  const dollars = (n: number) => `$${(n / 1000).toFixed(2)}`;
  const capped = spent >= cap;
  const subject = capped
    ? "X mentions paused: monthly read cap reached"
    : "X mentions: half of this month's read cap used";
  logger.warn(subject, { postsRead: spent, cap });
  await sendAlert({
    subject,
    paragraphs: [
      `The homepage's live posts mystery has read ${spent.toLocaleString("en-US")} posts from X this month, about ${dollars(spent)} at $0.001 a post. The cap is ${cap.toLocaleString("en-US")} posts (${dollars(cap)}).`,
      capped
        ? "It has stopped asking X for new posts until next month. To keep going, raise X_MONTHLY_POST_CAP and redeploy."
        : "Nothing has changed yet. It stops by itself at the cap.",
    ],
  });
}

/** Adds posts read to this month's count and sends any alert now due. */
async function recordReads(read: number, now: Date): Promise<void> {
  const cap = CONFIG.X_MONTHLY_POST_CAP;
  const usage = await mongoService.publicStat.findOneAndUpdate(
    { _id: monthKey(now) },
    { $inc: { count: read } },
    { upsert: true, returnDocument: "after" },
  );
  const spent = usage?.count ?? read;
  const alerted = (usage && "alerted" in usage && usage.alerted) || [];
  for (const share of ALERT_SHARES) {
    if (spent < cap * share || alerted.includes(share)) continue;
    await mongoService.publicStat.updateOne(
      { _id: monthKey(now) },
      { $addToSet: { alerted: share } },
    );
    await alertOwner(spent, cap).catch((error) =>
      logger.error("X mentions alert failed", error),
    );
  }
}

async function readsThisMonth(now: Date): Promise<number> {
  const usage = await mongoService.publicStat.findOne({ _id: monthKey(now) });
  return usage?.count ?? 0;
}

/** One poll of X. Returns quietly when off, paused or near the cap. */
export async function pollXMentions(now = new Date()): Promise<void> {
  const keys = xMentionKeys();
  if (!keys || Date.now() < pausedUntil) return;
  const accountId = xAccountId(keys.accessToken);
  if (!accountId) {
    logger.error("X access token doesn't start with an account id");
    return;
  }
  // Leave room for one full page so a poll can never step over the cap.
  const cap = CONFIG.X_MONTHLY_POST_CAP;
  const spent = await readsThisMonth(now);
  if (spent + X_MENTIONS_PAGE > cap) {
    if (spent < cap) await recordReads(cap - spent, now);
    return;
  }

  const url = `https://api.x.com/2/users/${accountId}/mentions`;
  const params: Record<string, string> = {
    max_results: String(X_MENTIONS_PAGE),
    "tweet.fields": "created_at",
  };
  if (sinceId) params["since_id"] = sinceId;
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, {
    headers: { Authorization: xOAuth1Header("GET", url, params, keys) },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    // 402: out of credit. 429: rate limited. Either way, back off.
    pausedUntil = Date.now() + BACKOFF_MS;
    logger.warn("X mentions request failed", { status: response.status });
    return;
  }
  const body = (await response.json()) as {
    data?: { id: string; text: string; created_at?: string }[];
    meta?: { newest_id?: string };
  };
  const fresh = (body.data ?? []).map((post) => ({
    id: post.id,
    text: post.text,
    createdAt: post.created_at ?? now.toISOString(),
  }));
  if (fresh.length) await recordReads(fresh.length, now);
  if (body.meta?.newest_id) sinceId = body.meta.newest_id;
  const seen = new Set(fresh.map((post) => post.id));
  posts = [...fresh, ...posts.filter((post) => !seen.has(post.id))].slice(
    0,
    KEEP_POSTS,
  );
}

export function startXMentionsPolling(): void {
  if (!isXMentionsEnabled() || timer !== undefined) return;
  const tick = () => {
    pollXMentions()
      .catch((error) => logger.error("X mentions poll failed", error))
      .finally(() => {
        timer = setTimeout(tick, X_MENTIONS_POLL_MS);
        timer.unref?.();
      });
  };
  tick();
}
