/**
 * Guest mailbox reads for the scheduled booking uptime journey.
 * Google (default) and Resend inbound (mail.compasscalendar.com) share the same contract.
 */

export type GuestInboxProvider = "google" | "resend";

const RESEND_RECEIVING_URL = "https://api.resend.com/emails/receiving";
/** How far back to search Resend received mail for a single journey run. */
const RESEND_SEARCH_DAYS = 2;
const RESEND_PAGE_LIMIT = 100;
const RESEND_MAX_PAGES = 10;
const RESEND_MAX_BODY_READS = 5;
const RESEND_FIXTURE_ADDRESS = /^[a-z0-9._+-]+@mail\.compasscalendar\.com$/i;

export function parseGuestInboxProvider(
  raw: string | undefined,
): GuestInboxProvider {
  if (raw === undefined || raw === "" || raw === "google") return "google";
  if (raw === "resend") return "resend";
  throw new Error(`Invalid UPTIME_GUEST_PROVIDER: ${raw}`);
}

export function parseMobileHostInbox(
  raw: string | undefined,
  guest: string,
): string | undefined {
  if (!raw?.trim()) return;
  const host = raw.trim().toLowerCase();
  if (!RESEND_FIXTURE_ADDRESS.test(host) || host === guest.toLowerCase()) {
    throw new Error("Use a distinct Compass inbound test address for the host");
  }
  return host;
}

function requiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing setting ${key}`);
  return value;
}

async function readJson<T>(response: Response, label: string): Promise<T> {
  if (!response.ok) throw new Error(`${label} returned ${response.status}`);
  return (await response.json()) as T;
}

async function googleAccessToken(refreshTokenKey: string): Promise<string> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: requiredEnv(refreshTokenKey),
      client_id: requiredEnv("GOOGLE_CLIENT_ID"),
      client_secret: requiredEnv("GOOGLE_CLIENT_SECRET"),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Google fixture authorization failed");
  const result = (await response.json()) as { access_token: string };
  return result.access_token;
}

async function authorizedGet<T>(url: URL, token: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  return readJson(response, "Fixture read");
}

/** Gmail query matching the uptime journey invitation message. */
export function googleInvitationInboxUrl(runName: string): URL {
  const inboxUrl = new URL(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages",
  );
  inboxUrl.searchParams.set("q", `"${runName}" filename:ics`);
  return inboxUrl;
}

/** UTC date string (`YYYY-MM-DD`) for the oldest received mail included in a Resend search. */
export function resendInvitationSearchStartDate(
  now: Date = new Date(),
): string {
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  start.setUTCDate(start.getUTCDate() - (RESEND_SEARCH_DAYS - 1));
  return start.toISOString().slice(0, 10);
}

export function resendReceivedEmailsListUrl(options: {
  guestEmail: string;
  startDate: string;
  after?: string;
}): URL {
  const url = new URL(RESEND_RECEIVING_URL);
  url.searchParams.set("to", options.guestEmail);
  url.searchParams.set("start_date", options.startDate);
  url.searchParams.set("limit", String(RESEND_PAGE_LIMIT));
  if (options.after) url.searchParams.set("after", options.after);
  return url;
}

export interface ResendReceivedAttachment {
  filename?: string | null;
  content_type?: string | null;
}

export interface ResendReceivedEmail {
  id: string;
  to?: string[];
  subject?: string;
  attachments?: ResendReceivedAttachment[];
}

function attachmentIsCalendarInvite(
  attachment: ResendReceivedAttachment,
): boolean {
  const name = attachment.filename?.toLowerCase() ?? "";
  return name.endsWith(".ics") || attachment.content_type === "text/calendar";
}

export function resendEmailMatchesInvitation(
  email: ResendReceivedEmail,
  guestEmail: string,
  runName: string,
): boolean {
  const guest = guestEmail.toLowerCase();
  const deliveredTo = (email.to ?? []).some(
    (address) => address.toLowerCase() === guest,
  );
  if (!deliveredTo) return false;
  if (!email.subject?.includes(runName)) return false;
  return (email.attachments ?? []).some(attachmentIsCalendarInvite);
}

export function countResendInvitationMessages(
  emails: readonly ResendReceivedEmail[],
  guestEmail: string,
  runName: string,
): number {
  return emails.filter((email) =>
    resendEmailMatchesInvitation(email, guestEmail, runName),
  ).length;
}

interface ResendReceivedInvitation extends ResendReceivedEmail {
  text?: string | null;
  html?: string | null;
}

function invitationText(html: string): string {
  let text = "";
  let skip = false;
  new HTMLRewriter()
    .on("script, style", {
      element(element) {
        skip = true;
        element.onEndTag(() => {
          skip = false;
        });
      },
    })
    .onDocument({
      text(chunk) {
        if (!skip) text += chunk.text;
      },
    })
    .transform(html);
  return text.replace(/&nbsp;|&#160;/gi, " ");
}

export function resendInvitationBodyMatches(
  email: ResendReceivedInvitation,
  guestEmail: string,
  runName: string,
): boolean {
  if (!resendEmailMatchesInvitation(email, guestEmail, runName)) return false;
  const htmlText = email.html ? invitationText(email.html) : undefined;
  return [email.text, htmlText].some((body) =>
    body?.replace(/\s+/g, " ").includes(runName),
  );
}

export async function verifyResendReceivedInvitation(
  email: ResendReceivedEmail,
  apiKey: string,
  guestEmail: string,
  runName: string,
): Promise<boolean> {
  if (
    !resendEmailMatchesInvitation(email, guestEmail, runName) ||
    !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(email.id)
  ) {
    return false;
  }
  const url = new URL(`${RESEND_RECEIVING_URL}/${email.id}`);
  url.searchParams.set("html_format", "cid");
  const detail = await authorizedGet<ResendReceivedInvitation>(url, apiKey);
  return (
    detail.id === email.id &&
    resendInvitationBodyMatches(detail, guestEmail, runName)
  );
}

export interface GuestInboxAccess {
  readonly verifyMailbox: (expectedEmail: string) => Promise<void>;
  readonly countInvitationMessages: (runName: string) => Promise<number>;
}

async function resendListInvitationMessages(
  apiKey: string,
  guestEmail: string,
  runName: string,
  verifyBody: boolean,
): Promise<number> {
  const startDate = resendInvitationSearchStartDate();
  const matches: ResendReceivedEmail[] = [];
  let after: string | undefined;
  for (let page = 0; page < RESEND_MAX_PAGES; page += 1) {
    const url = resendReceivedEmailsListUrl({
      guestEmail,
      startDate,
      after,
    });
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`Resend received mail returned ${response.status}`);
    }
    const pageResult = (await response.json()) as {
      has_more?: boolean;
      data?: ResendReceivedEmail[];
    };
    for (const email of pageResult.data ?? []) {
      if (resendEmailMatchesInvitation(email, guestEmail, runName)) {
        matches.push(email);
      }
    }
    if (!pageResult.has_more) break;
    const lastId = pageResult.data?.at(-1)?.id;
    if (!lastId || lastId === after) break;
    after = lastId;
  }
  if (!verifyBody) return matches.length;
  let count = 0;
  for (const email of matches.slice(0, RESEND_MAX_BODY_READS)) {
    if (
      await verifyResendReceivedInvitation(email, apiKey, guestEmail, runName)
    ) {
      count += 1;
    }
  }
  return count;
}

export async function createGuestInboxAccess(
  provider: GuestInboxProvider,
  options: { verifyResendBody?: boolean } = {},
): Promise<GuestInboxAccess> {
  if (provider === "google") {
    const token = await googleAccessToken("UPTIME_GUEST_REFRESH_TOKEN");
    return {
      async verifyMailbox(expectedEmail: string) {
        const mailbox = await authorizedGet<{ emailAddress: string }>(
          new URL("https://gmail.googleapis.com/gmail/v1/users/me/profile"),
          token,
        );
        if (
          expectedEmail.toLowerCase() !== mailbox.emailAddress.toLowerCase()
        ) {
          throw new Error("Fixture inbox does not match the guest");
        }
      },
      async countInvitationMessages(runName: string) {
        const inbox = await authorizedGet<{ messages?: unknown[] }>(
          googleInvitationInboxUrl(runName),
          token,
        );
        return inbox.messages?.length ?? 0;
      },
    };
  }

  const apiKey = requiredEnv("UPTIME_RESEND_API_KEY");
  return {
    async verifyMailbox(expectedEmail: string) {
      const probe = resendReceivedEmailsListUrl({
        guestEmail: expectedEmail,
        startDate: resendInvitationSearchStartDate(),
      });
      probe.searchParams.set("limit", "1");
      const response = await fetch(probe, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        throw new Error("Resend fixture authorization failed");
      }
    },
    countInvitationMessages(runName: string) {
      return resendListInvitationMessages(
        apiKey,
        requiredEnv("UPTIME_GUEST_EMAIL"),
        runName,
        options.verifyResendBody === true,
      );
    },
  };
}
