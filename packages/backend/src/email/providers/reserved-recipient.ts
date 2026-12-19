import { normalizeEmail } from "@core/util/email.util";
import { type EmailProvider } from "@backend/email/providers/email.port";

/**
 * Top-level domains that can never receive mail: RFC 2606 (`test`,
 * `example`, `invalid`, `localhost`) and RFC 6762 (`local`, link-local only).
 */
const RESERVED_TLDS = new Set([
  "example",
  "invalid",
  "local",
  "localhost",
  "test",
]);

/**
 * Whole domains that never take mail for us. The RFC 2606 documentation
 * domains publish a null MX. `resend.dev` holds Resend's test inboxes
 * (`delivered@`, `bounced@`, `complained@`): they simulate outcomes, but a
 * simulated bounce still counts against the real sending domain's rate.
 */
const RESERVED_DOMAINS = [
  "example.com",
  "example.net",
  "example.org",
  "resend.dev",
] as const;

export const RESERVED_TEST_RECIPIENT_REASON = "Reserved test recipient";

/**
 * True for addresses that can only bounce or exist to simulate a bounce:
 * reserved domains, Resend's test inboxes, and single-label hosts. Journey
 * and probe accounts (`@compasscaltest.invalid`) land here too.
 */
export function isReservedTestRecipient(email: string): boolean {
  const normalized = normalizeEmail(email);
  const at = normalized.lastIndexOf("@");
  if (at < 0) return false;
  // Trailing dots name the same host ("example.com."). Trimmed without a
  // regex: the address is user input.
  let end = normalized.length;
  while (end > at + 1 && normalized[end - 1] === ".") end -= 1;
  const domain = normalized.slice(at + 1, end);
  if (!domain) return false;
  const labels = domain.split(".");
  const tld = labels[labels.length - 1] ?? "";
  if (labels.length < 2 || RESERVED_TLDS.has(tld)) return true;
  return RESERVED_DOMAINS.some(
    (reserved) => domain === reserved || domain.endsWith(`.${reserved}`),
  );
}

/** Thrown instead of sending; carries no address so logs stay clean. */
export class ReservedRecipientError extends Error {
  constructor() {
    super(RESERVED_TEST_RECIPIENT_REASON);
    this.name = "ReservedRecipientError";
  }
}

/**
 * Guards a provider that really delivers mail. Staging and production share
 * one sending domain, so a QA or probe send to a test address from either
 * one dents the production bounce rate. The log provider stays unguarded:
 * it never leaves the process, and tests use reserved addresses on purpose.
 */
export function withReservedRecipientGuard(
  provider: EmailProvider,
): EmailProvider {
  return {
    verifyWebhook: (rawBody, headers) =>
      provider.verifyWebhook(rawBody, headers),
    send: async (input) => {
      if (isReservedTestRecipient(input.to)) {
        throw new ReservedRecipientError();
      }
      return provider.send(input);
    },
  };
}
