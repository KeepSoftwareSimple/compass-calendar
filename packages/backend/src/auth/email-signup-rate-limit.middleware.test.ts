import { NodeEnv } from "@core/constants/core.constants";
import { shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven } from "@backend/auth/email-signup-rate-limit-skip.predicates";
import { describe, expect, it } from "bun:test";

describe("shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven", () => {
  it("never skips in production, even when the synthetic header is set", () => {
    expect(
      shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven(
        NodeEnv.Production,
        true,
      ),
    ).toBe(false);
  });

  it("skips on staging when the synthetic journey header is set", () => {
    expect(
      shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven(
        NodeEnv.Staging,
        true,
      ),
    ).toBe(true);
  });

  it("does not skip on staging without the synthetic header", () => {
    expect(
      shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven(
        NodeEnv.Staging,
        false,
      ),
    ).toBe(false);
  });

  it("does not skip in development, even with the synthetic header", () => {
    expect(
      shouldSkipEmailSignupRateLimitForSyntheticJourneyGiven(
        NodeEnv.Development,
        true,
      ),
    ).toBe(false);
  });
});
