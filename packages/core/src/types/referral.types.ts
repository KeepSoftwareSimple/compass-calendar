import { z } from "zod/v4";

/** Eight characters from an alphabet with no look-alikes (no 0/O, 1/I/L). */
export const REFERRAL_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const REFERRAL_CODE_LENGTH = 8;
const REFERRAL_CODE_PATTERN = new RegExp(
  `^[${REFERRAL_CODE_ALPHABET}]{${REFERRAL_CODE_LENGTH}}$`,
);

export const ReferralCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(REFERRAL_CODE_PATTERN);

/** The query param a referral link carries: `/?ref=ABCD2345`. */
export const REFERRAL_QUERY_PARAM = "ref";

export const ReferralCreditSchema = z.object({
  amount: z.number().int().nonnegative(),
  currency: z.string(),
});

export const ReferralSummaryResponseSchema = z.object({
  code: ReferralCodeSchema,
  url: z.string(),
  /** Friends who signed up with this link. */
  signedUp: z.number().int().nonnegative(),
  /** Friends whose first payment earned this account a credit. */
  rewarded: z.number().int().nonnegative(),
  /** What each side gets, from the Stripe coupon. Null when unavailable. */
  credit: ReferralCreditSchema.nullable(),
  /** This account joined through a friend and has the discount waiting. */
  referredDiscountPending: z.boolean(),
});
export type ReferralSummaryResponse = z.infer<
  typeof ReferralSummaryResponseSchema
>;

export const ReferralClaimRequestSchema = z
  .object({ code: ReferralCodeSchema })
  .strict();
export type ReferralClaimRequest = z.infer<typeof ReferralClaimRequestSchema>;

export const ReferralClaimResponseSchema = z.object({
  claimed: z.boolean(),
});
export type ReferralClaimResponse = z.infer<typeof ReferralClaimResponseSchema>;
