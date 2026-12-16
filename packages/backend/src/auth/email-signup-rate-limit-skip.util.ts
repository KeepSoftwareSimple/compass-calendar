import { shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven } from "@backend/auth/email-signup-rate-limit-skip.predicates";
import { CONFIG } from "@backend/common/constants/config.constants";
import { isSyntheticSignupFromRequestHeader } from "@backend/common/context/synthetic-signup.context";

/**
 * Nightly journey signups on staging share the global signup budget with real
 * traffic. Only the staging deployment may skip; production must ignore the
 * client-spoofable synthetic header (#5565).
 */
export function shouldSkipEmailSignupRateLimitForSyntheticJourney(): boolean {
  return shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven(
    CONFIG.NODE_ENV,
    isSyntheticSignupFromRequestHeader(),
  );
}
