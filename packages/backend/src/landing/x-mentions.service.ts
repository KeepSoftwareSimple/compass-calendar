import { Logger } from "@core/logger/winston.logger";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { renderPlainEmail } from "@backend/email/email-layout";
import { buildEmailProvider } from "@backend/email/providers/email.client";

const logger = Logger("app:x-mentions");

/**
 * Posts on X that mention the Compass account, for the homepage's live posts
 * mystery. One poll every two minutes asks only for posts newer than the last
 * one seen, so X bills each post once ($0.005 a post read with the app's
 * bearer token). Visitors read the cache and never cause a call to X.
 *
 * Spending guard: every post read is counted per calendar month in Mongo.
 * Fetching stops before X_MONTHLY_POST_CAP (default 2,000 posts, $10), and
 * the owner is emailed at half the cap and at the cap.
 */
export const X_MENTIONS_POLL_MS = 2 * 60_000;
const BACKOFF_MS = 15 * 60_000;
export const X_MENTIONS_PAGE = 20;
export const X_DOLLARS_PER_POST = 0.005;
// A user lookup costs $0.010, two posts' worth.
const LOOKUP_COST_IN_POSTS = 2;
const KEEP_POSTS = 30;
const ALERT_SHARES = [0.5, 1];
const API = "https://api.x.com/2";

export interface XMentionPost {
  id: string;
  text: string;
  createdAt: string;
}

let posts: XMentionPost[] = [];
let sinceId: string | undefined;
let accountId: string | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let pausedUntil = 0;

export function isXMentionsEnabled(): boolean {
  return Boolean(CONFIG.X_BEARER_TOKEN);
}

export function cachedXMentions(): XMentionPost[] {
  return posts;
}

export function resetXMentionsForTests(): void {
  posts = [];
  sinceId = undefined;
  accountId = undefined;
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
  const dollars = (n: number) => `$${(n * X_DOLLARS_PER_POST).toFixed(2)}`;
  const capped = spent >= cap;
  const subject = capped
    ? "X mentions paused: monthly read cap reached"
    : "X mentions: half of this month's read cap used";
  logger.warn(subject, { postsRead: spent, cap });
  await sendAlert({
    subject,
    paragraphs: [
      `The homepage's live posts mystery has read ${spent.toLocaleString("en-US")} posts from X this month, about ${dollars(spent)} at $${X_DOLLARS_PER_POST} a post. The cap is ${cap.toLocaleString("en-US")} posts (${dollars(cap)}).`,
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

// X ids are numbers. Anything else from a response is dropped, so no value
// X sends back can reshape the next request's URL.
const X_ID = /^\d{1,20}$/;
const xId = (value: unknown): string | undefined =>
  typeof value === "string" && X_ID.test(value) ? value : undefined;

async function getX(url: URL, token: string): Promise<Response | null> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return response;
  // 402: out of credit. 429: rate limited. Either way, back off.
  pausedUntil = Date.now() + BACKOFF_MS;
  logger.warn("X request failed", { status: response.status });
  return null;
}

/** One poll of X. Returns quietly when off, paused or near the cap. */
export async function pollXMentions(now = new Date()): Promise<void> {
  const token = CONFIG.X_BEARER_TOKEN;
  if (!token || Date.now() < pausedUntil) return;
  // Leave room for one full page so a poll can never step over the cap.
  const cap = CONFIG.X_MONTHLY_POST_CAP;
  const spent = await readsThisMonth(now);
  if (spent + X_MENTIONS_PAGE + LOOKUP_COST_IN_POSTS > cap) {
    if (spent < cap) await recordReads(cap - spent, now);
    return;
  }

  if (!accountId) {
    if (!/^\w{1,15}$/.test(CONFIG.X_USERNAME)) {
      logger.error("X_USERNAME isn't a valid X handle");
      return;
    }
    const found = await getX(
      new URL(`${API}/users/by/username/${CONFIG.X_USERNAME}`),
      token,
    );
    if (!found) return;
    await recordReads(LOOKUP_COST_IN_POSTS, now);
    accountId = xId(
      ((await found.json()) as { data?: { id?: unknown } }).data?.id,
    );
    if (!accountId) return;
  }

  const url = new URL(`${API}/users/${accountId}/mentions`);
  url.searchParams.set("max_results", String(X_MENTIONS_PAGE));
  url.searchParams.set("tweet.fields", "created_at");
  if (sinceId) url.searchParams.set("since_id", sinceId);
  const response = await getX(url, token);
  if (!response) return;
  const body = (await response.json()) as {
    data?: { id: unknown; text: string; created_at?: string }[];
    meta?: { newest_id?: unknown };
  };
  const fresh = (body.data ?? []).flatMap((post) => {
    const id = xId(post.id);
    return id
      ? [
          {
            id,
            text: String(post.text),
            createdAt: post.created_at ?? now.toISOString(),
          },
        ]
      : [];
  });
  if (body.data?.length) await recordReads(body.data.length, now);
  sinceId = xId(body.meta?.newest_id) ?? sinceId;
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
