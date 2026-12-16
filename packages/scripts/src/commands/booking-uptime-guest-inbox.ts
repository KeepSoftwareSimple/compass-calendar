/**
 * Guest mailbox reads for the scheduled booking uptime journey.
 * Google (default) and Microsoft guest inboxes share the same contract.
 */

export type GuestInboxProvider = "google" | "microsoft";

const MICROSOFT_TOKEN_URL =
  "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const MICROSOFT_GRAPH_ME_URL = "https://graph.microsoft.com/v1.0/me";

export function parseGuestInboxProvider(
  raw: string | undefined,
): GuestInboxProvider {
  if (raw === undefined || raw === "" || raw === "google") return "google";
  if (raw === "microsoft") return "microsoft";
  throw new Error(`Invalid UPTIME_GUEST_PROVIDER: ${raw}`);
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

async function microsoftAccessToken(refreshTokenKey: string): Promise<string> {
  const response = await fetch(MICROSOFT_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: requiredEnv(refreshTokenKey),
      client_id: requiredEnv("MICROSOFT_CLIENT_ID"),
      client_secret: requiredEnv("MICROSOFT_CLIENT_SECRET"),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const result = (await response.json()) as {
    access_token?: string;
    error?: string;
  };
  if (!response.ok || !result.access_token) {
    throw new Error("Microsoft fixture authorization failed");
  }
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

/** OData filter for Microsoft Graph invitation messages with an ICS attachment. */
export function microsoftInvitationMessagesFilter(runName: string): string {
  const escaped = runName.replace(/'/g, "''");
  return `contains(subject,'${escaped}') and hasAttachments eq true`;
}

export function microsoftInvitationInboxUrl(runName: string): URL {
  const inboxUrl = new URL("https://graph.microsoft.com/v1.0/me/messages");
  inboxUrl.searchParams.set(
    "$filter",
    microsoftInvitationMessagesFilter(runName),
  );
  inboxUrl.searchParams.set("$expand", "attachments($select=name,contentType)");
  inboxUrl.searchParams.set("$select", "id,subject,hasAttachments");
  inboxUrl.searchParams.set("$top", "25");
  return inboxUrl;
}

interface MicrosoftAttachment {
  name?: string;
  contentType?: string;
}

interface MicrosoftMessage {
  attachments?: MicrosoftAttachment[];
}

function messageHasIcsAttachment(message: MicrosoftMessage): boolean {
  return (
    message.attachments?.some(
      (attachment) =>
        attachment.name?.toLowerCase().endsWith(".ics") ||
        attachment.contentType === "text/calendar",
    ) ?? false
  );
}

export function countMicrosoftInvitationMessages(payload: {
  value?: MicrosoftMessage[];
}): number {
  return (payload.value ?? []).filter(messageHasIcsAttachment).length;
}

export interface GuestInboxAccess {
  readonly verifyMailbox: (expectedEmail: string) => Promise<void>;
  readonly countInvitationMessages: (runName: string) => Promise<number>;
}

export async function createGuestInboxAccess(
  provider: GuestInboxProvider,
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

  const token = await microsoftAccessToken("UPTIME_GUEST_REFRESH_TOKEN");
  return {
    async verifyMailbox(expectedEmail: string) {
      const profile = await authorizedGet<{
        mail?: string;
        userPrincipalName?: string;
      }>(new URL(MICROSOFT_GRAPH_ME_URL), token);
      const mailbox = (profile.mail ?? profile.userPrincipalName ?? "").trim();
      if (!mailbox) {
        throw new Error("Fixture inbox does not match the guest");
      }
      if (expectedEmail.toLowerCase() !== mailbox.toLowerCase()) {
        throw new Error("Fixture inbox does not match the guest");
      }
    },
    async countInvitationMessages(runName: string) {
      const inbox = await authorizedGet<{ value?: MicrosoftMessage[] }>(
        microsoftInvitationInboxUrl(runName),
        token,
      );
      return countMicrosoftInvitationMessages(inbox);
    },
  };
}
