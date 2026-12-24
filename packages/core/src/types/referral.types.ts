import { z } from "zod/v4";
import { parseReferralCode } from "@core/util/referral-code.util";

export {
  REFERRAL_CODE_ALPHABET,
  REFERRAL_CODE_LENGTH,
  REFERRAL_QUERY_PARAM,
} from "@core/util/referral-code.util";

export const ReferralCodeSchema = z
  .string()
  .trim()
  .transform((value) => parseReferralCode(value))
  .refine((code): code is string => code !== null, {
    message: "Invalid referral code",
  });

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
