import { GOOGLE_SCOPES } from "@core/providers/google.scopes";
import { completeProviderAuthorization } from "./complete-provider-authorization";
import {
  GOOGLE_AUTHORIZATION_ERROR_MESSAGE,
  PROVIDER_AUTH_CANCELLED_MESSAGE,
  PROVIDER_AUTH_SCOPES_REQUIRED,
} from "./provider-authorization.constants";
import {
  consumeGoogleAuthNeedsConsentRetry,
  readProviderAuthorizationIntent,
  writeProviderAuthorizationIntent,
} from "./provider-authorization.storage";
import { beforeEach, describe, expect, it, mock } from "bun:test";

const makeDeps = () => ({
  authApi: {
    loginOrSignup: mock(async () => ({
      createdNewRecipeUser: false,
      status: "OK" as const,
      user: { emails: ["user@example.com"] },
    })),
  },
  completeAuthentication: mock(async () => undefined),
});

const callbackSearch = (state: string, scope: string) =>
  `?state=${encodeURIComponent(
    state,
  )}&code=auth-code&scope=${encodeURIComponent(scope)}`;

describe("completeProviderAuthorization", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("completes a saved Google sign-in intent", async () => {
    const deps = makeDeps();
    writeProviderAuthorizationIntent("google", "state-1", {
      intent: "signIn",
      returnPath: "/week",
      createdAt: Date.now(),
    });

    await expect(
      completeProviderAuthorization({
        provider: "google",
        ...deps,
        search: callbackSearch("state-1", GOOGLE_SCOPES.join(" ")),
      }),
    ).resolves.toEqual({
      status: "completed",
      returnPath: "/week",
      isNewUser: false,
    });

    expect(deps.authApi.loginOrSignup).toHaveBeenCalledWith(
      expect.objectContaining({
        thirdPartyId: "google",
        redirectURIInfo: expect.objectContaining({
          redirectURIQueryParams: expect.objectContaining({
            code: "auth-code",
            state: "state-1",
          }),
        }),
      }),
    );
    expect(readProviderAuthorizationIntent("google", "state-1")).toBeNull();
  });

  it("completes a Microsoft sign-in whose callback carries no scope", async () => {
    const deps = makeDeps();
    writeProviderAuthorizationIntent("microsoft", "ms-state", {
      intent: "signIn",
      returnPath: "/week",
      createdAt: Date.now(),
    });

    await expect(
      completeProviderAuthorization({
        provider: "microsoft",
        ...deps,
        // Microsoft returns only `code` and `state` on the redirect.
        search: "?state=ms-state&code=auth-code",
      }),
    ).resolves.toEqual({
      status: "completed",
      returnPath: "/week",
      isNewUser: false,
    });

    expect(deps.authApi.loginOrSignup).toHaveBeenCalledWith(
      expect.objectContaining({
        thirdPartyId: "active-directory",
      }),
    );
  });

  it("checks callback scopes only where the provider sends them", () => {
    expect(PROVIDER_AUTH_SCOPES_REQUIRED.google).toEqual([...GOOGLE_SCOPES]);
    expect(PROVIDER_AUTH_SCOPES_REQUIRED.microsoft).toEqual([]);
  });

  it("completes a Microsoft sign-in that took longer than ten minutes", async () => {
    const deps = makeDeps();
    writeProviderAuthorizationIntent("microsoft", "slow-state", {
      intent: "signIn",
      returnPath: "/week",
      createdAt: Date.now() - 13 * 60 * 1000,
    });

    await expect(
      completeProviderAuthorization({
        provider: "microsoft",
        ...deps,
        search: "?state=slow-state&code=auth-code",
      }),
    ).resolves.toMatchObject({ status: "completed" });
  });

  it("marks the next Google attempt for a forced consent retry", async () => {
    const deps = makeDeps();
    deps.authApi.loginOrSignup = mock(async () => {
      throw Object.assign(new Error("Conflict"), {
        response: {
          data: {
            code: "GOOGLE_REFRESH_TOKEN_MISSING",
            message:
              "Google did not grant a fresh authorization. Please try again.",
          },
        },
      });
    });
    writeProviderAuthorizationIntent("google", "state-4", {
      intent: "signIn",
      returnPath: "/week",
      createdAt: Date.now(),
    });

    expect(consumeGoogleAuthNeedsConsentRetry()).toBe(false);

    await expect(
      completeProviderAuthorization({
        provider: "google",
        ...deps,
        search: callbackSearch("state-4", GOOGLE_SCOPES.join(" ")),
      }),
    ).resolves.toEqual({
      status: "failed",
      message: "Google did not grant a fresh authorization. Please try again.",
      returnPath: "/week",
      reason: "oauth_exchange_failed",
      error: "GOOGLE_REFRESH_TOKEN_MISSING",
    });

    expect(consumeGoogleAuthNeedsConsentRetry()).toBe(true);
  });

  // Declining at the consent screen used to share the generic authorization
  // error, which read as a Compass crash and hid a whole class of drop-off
  // inside the error count.
  it("reports a consent-screen cancel as its own calm outcome", async () => {
    const deps = makeDeps();
    writeProviderAuthorizationIntent("google", "state-5", {
      intent: "signIn",
      returnPath: "/week",
      createdAt: Date.now(),
    });

    await expect(
      completeProviderAuthorization({
        provider: "google",
        ...deps,
        search: "?state=state-5&error=access_denied",
      }),
    ).resolves.toEqual({
      status: "failed",
      message: PROVIDER_AUTH_CANCELLED_MESSAGE,
      returnPath: "/week",
      reason: "oauth_user_cancelled",
      error: "access_denied",
    });

    expect(deps.authApi.loginOrSignup).not.toHaveBeenCalled();
  });

  it("names the reason for each early return", async () => {
    const deps = makeDeps();
    // The stored intent is consumed on read, so each case seeds its own.
    const seed = (state: string) =>
      writeProviderAuthorizationIntent("google", state, {
        intent: "signIn",
        returnPath: "/week",
        createdAt: Date.now(),
      });

    seed("state-6a");
    await expect(
      completeProviderAuthorization({
        provider: "google",
        ...deps,
        search: "?code=abc",
      }),
    ).resolves.toMatchObject({ reason: "oauth_missing_state" });

    await expect(
      completeProviderAuthorization({
        provider: "google",
        ...deps,
        search: "?state=unknown-state&code=abc",
      }),
    ).resolves.toMatchObject({ reason: "oauth_missing_intent" });

    seed("state-6b");
    await expect(
      completeProviderAuthorization({
        provider: "google",
        ...deps,
        search: "?state=state-6b",
      }),
    ).resolves.toMatchObject({ reason: "oauth_missing_code" });
  });

  it("reports short scopes separately from a generic failure", async () => {
    const deps = makeDeps();
    writeProviderAuthorizationIntent("google", "state-7", {
      intent: "signIn",
      returnPath: "/week",
      createdAt: Date.now(),
    });

    await expect(
      completeProviderAuthorization({
        provider: "google",
        ...deps,
        search: callbackSearch("state-7", "openid email"),
      }),
    ).resolves.toMatchObject({
      reason: "oauth_missing_scopes",
      message: GOOGLE_AUTHORIZATION_ERROR_MESSAGE,
    });
  });
});
