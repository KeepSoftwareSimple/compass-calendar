const DAY_MS = 24 * 60 * 60 * 1000;

type Kind = "resume-draft" | "share-link";

interface HostState {
  email: string;
  emailVerified: boolean;
  optedIn: boolean;
  suppressed: boolean;
  active: boolean;
  synthetic: boolean;
  firstSavedDraftAt: Date | null;
  firstPublishedAt: Date | null;
  pageState: "draft" | "published" | "paused";
  shareEvidence: "unknown" | "not-shared" | "shared";
  hasBooking: boolean;
  bookingUrl: string | null;
}

interface NudgePolicy {
  enabled?: boolean;
  enrollFrom: Date;
  now: Date;
}

export function selectMeetHostNudge(
  host: HostState | null,
  policy: NudgePolicy,
): Kind | null {
  if (
    policy.enabled !== true ||
    !host?.email ||
    !host.emailVerified ||
    !host.optedIn ||
    host.suppressed ||
    !host.active ||
    host.synthetic ||
    host.hasBooking
  ) {
    return null;
  }

  const due = (at: Date | null) =>
    at !== null &&
    at.getTime() >= policy.enrollFrom.getTime() &&
    policy.now.getTime() - at.getTime() >= DAY_MS &&
    policy.now.getTime() - at.getTime() < 7 * DAY_MS;

  if (
    host.pageState === "draft" &&
    !host.firstPublishedAt &&
    due(host.firstSavedDraftAt)
  ) {
    return "resume-draft";
  }
  if (
    host.pageState === "published" &&
    host.shareEvidence === "not-shared" &&
    host.bookingUrl &&
    due(host.firstPublishedAt)
  ) {
    return "share-link";
  }
  return null;
}

interface NudgeMessage {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
  headers: Record<string, string>;
}

interface NudgeDelivery {
  /** Return null for a missing, deleted, or definitively ineligible account. */
  readHost: () => Promise<HostState | null>;
  /** Durable atomic insert-if-absent, unique per idempotency key. */
  claim: (idempotencyKey: string) => Promise<boolean>;
  send: (message: NudgeMessage) => Promise<void>;
}

/** Intentionally unwired until confirmed host evidence and consent are available. */
export async function deliverMeetHostNudge(
  policy: NudgePolicy,
  options: {
    hostId: string;
    settingsUrl: string;
    unsubscribeUrl: string;
  },
  delivery: NudgeDelivery,
): Promise<boolean> {
  if (
    policy.enabled !== true ||
    !options.unsubscribeUrl.startsWith("https://")
  ) {
    return false;
  }
  const initial = await delivery.readHost();
  const kind = selectMeetHostNudge(initial, policy);
  if (!initial || !kind) return false;
  const idempotencyKey = `meet-host-nudge:${options.hostId}:${kind}`;
  if (!(await delivery.claim(idempotencyKey))) return false;

  // Publishing, sharing, opting out, or changing address can happen after selection.
  // A failed/ambiguous transport result consumes the claim rather than risking a duplicate.
  const fresh = await delivery.readHost();
  if (
    !fresh ||
    fresh.email !== initial.email ||
    selectMeetHostNudge(fresh, policy) !== kind
  ) {
    return false;
  }

  const isDraft = kind === "resume-draft";
  const body = isDraft
    ? `Your booking page is saved as a draft. Finish setting your hours and publish when you're ready: ${options.settingsUrl}`
    : `Your Compass Meet page is ready. Want to send it to a client? Copy this:\n\nPick a time that works for you: ${fresh.bookingUrl}\n\nManage your booking page: ${options.settingsUrl}`;
  await delivery.send({
    to: fresh.email,
    subject: isDraft
      ? "Finish setting up your booking page"
      : "An easy way to share your booking link",
    text: `${body}\n\nStop Meet setup emails: ${options.unsubscribeUrl}`,
    idempotencyKey,
    headers: {
      "List-Unsubscribe": `<${options.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  return true;
}
