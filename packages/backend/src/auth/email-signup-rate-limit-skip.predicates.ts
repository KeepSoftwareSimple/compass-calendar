import { NodeEnv } from "@core/constants/core.constants";

/** Staging-only skip for trusted automation signups (see middleware). */
export function shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven(
  nodeEnv: NodeEnv | string,
  hasSyntheticSignupHeader: boolean,
): boolean {
  return nodeEnv === NodeEnv.Staging && hasSyntheticSignupHeader;
}
