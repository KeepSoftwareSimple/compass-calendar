import { normalizeEmail } from "@core/util/email.util";

const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/**
 * The inbox an address really delivers to, for telling one person apart from
 * another. Gmail ignores dots and everything after `+`, so
 * `j.o.e+x@gmail.com` and `joe@gmail.com` are the same person. Other domains
 * keep their dots, but `+tags` are dropped everywhere: no mainstream provider
 * routes a tagged address to someone else.
 */
export const canonicalInboxEmail = (email: string): string => {
  const normalized = normalizeEmail(email);
  const at = normalized.lastIndexOf("@");
  if (at <= 0) return normalized;
  let local = normalized.slice(0, at);
  let domain = normalized.slice(at + 1);
  const plus = local.indexOf("+");
  if (plus >= 0) local = local.slice(0, plus);
  if (GMAIL_DOMAINS.has(domain)) {
    local = local.replaceAll(".", "");
    domain = "gmail.com";
  }
  return `${local}@${domain}`;
};
