import {
  oauthFailedReasonFromSignupFailure,
  trackOAuthSignupFailed,
} from "@web/auth/posthog/oauth-signup-funnel";
import * as signupFunnel from "@web/auth/posthog/signup-funnel";
import * as track from "@web/auth/posthog/track";
import { afterAll, afterEach, describe, expect, it, spyOn } from "bun:test";

describe("oauth-signup-funnel", () => {
  const trackSpy = spyOn(track, "track").mockImplementation(() => {});
  const signupFailedSpy = spyOn(
    signupFunnel,
    "trackSignupFailed",
  ).mockImplementation(() => {});

  afterAll(() => {
    trackSpy.mockRestore();
    signupFailedSpy.mockRestore();
  });

  afterEach(() => {
    trackSpy.mockClear();
    signupFailedSpy.mockClear();
  });

  it("maps signup failure reasons to oauth_failed reasons", () => {
    expect(oauthFailedReasonFromSignupFailure("oauth_user_cancelled")).toBe(
      "access_denied",
    );
    expect(oauthFailedReasonFromSignupFailure("oauth_missing_state")).toBe(
      "invalid_state",
    );
    expect(oauthFailedReasonFromSignupFailure("oauth_missing_code")).toBe(
      "missing_code",
    );
    expect(oauthFailedReasonFromSignupFailure("oauth_exchange_failed")).toBe(
      "token_exchange_failed",
    );
  });

  it("records missing scopes as a signup failure but not an oauth failure", () => {
    trackOAuthSignupFailed({
      provider: "google",
      reason: "oauth_missing_scopes",
    });

    expect(trackSpy).not.toHaveBeenCalled();
    expect(signupFailedSpy).toHaveBeenCalledWith("oauth_missing_scopes", {
      method: "google",
      step: undefined,
      error: undefined,
    });
  });

  it("records real failures as oauth failures", () => {
    trackOAuthSignupFailed({
      provider: "google",
      reason: "oauth_exchange_failed",
    });

    expect(trackSpy).toHaveBeenCalledWith("oauth_failed", {
      provider: "google",
      reason: "token_exchange_failed",
    });
  });
});
