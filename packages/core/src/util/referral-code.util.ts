/** Alphabet with no look-alikes (no 0/O, 1/I/L). Shared with referral API types. */
export const REFERRAL_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const REFERRAL_CODE_LENGTH = 8;

/** Query param on referral links: `/?ref=ABCD2345`. */
export const REFERRAL_QUERY_PARAM = "ref";

const REFERRAL_CODE_PATTERN = new RegExp(
  `^[${REFERRAL_CODE_ALPHABET}]{${REFERRAL_CODE_LENGTH}}$`,
);

/** Normalizes and validates a referral code, or returns null when invalid. */
export function parseReferralCode(
  raw: string | null | undefined,
): string | null {
  if (raw == null || raw === "") return null;
  const normalized = raw.trim().toUpperCase();
  return REFERRAL_CODE_PATTERN.test(normalized) ? normalized : null;
}
