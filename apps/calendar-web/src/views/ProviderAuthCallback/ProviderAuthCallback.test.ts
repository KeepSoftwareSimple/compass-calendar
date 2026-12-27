import { createTestToastPort } from "@web/__tests__/helpers/web-test-seams";
import { AuthApi, OAuthExchangeTimeoutError } from "@web/api/auth.api";
import { session } from "@web/auth/compass/session/Session";
import { PROVIDER_AUTH_SCOPES_REQUIRED } from "@web/auth/providers/authorization/provider-authorization.constants";
import {
  readProviderAuthorizationIntent,
  writeProviderAuthorizationIntent,
} from "@web/auth/providers/authorization/provider-authorization.storage";
import { readProviderSignInError } from "@web/auth/providers/authorization/provider-sign-in-error.store";
import {
  resetMissingPermissionsStoreForTests,
  selectMissingPermissionsProvider,
  selectMissingPermissionsSurface,
  useMissingPermissionsStore,
} from "@web/auth/providers/missing-permissions.store";
import { flushPendingShellToast } from "@web/common/utils/toast/pending-shell-toast";
import { registerToastPort } from "@web/common/utils/toast/toast.port";
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

mock.module(
  "@web/auth/providers/authorization/relay-provider-oauth-callback-telemetry",
  () => ({
    relayProviderOAuthCallbackTelemetry: () => undefined,
  }),
);

const { completeProviderAuthCallback } = await import(
  "@web/views/ProviderAuthCallback/ProviderAuthCallback"
);
const oauthSignupFunnel = await import("@web/auth/posthog/oauth-signup-funnel");

const GOOGLE_SCOPES_REQUIRED = PROVIDER_AUTH_SCOPES_REQUIRED.google;

const mockLoginOrSignup = mock();
const realLoginOrSignup = AuthApi.loginOrSignup;
AuthApi.loginOrSignup = mockLoginOrSignup as typeof AuthApi.loginOrSignup;

afterAll(() => {
  AuthApi.loginOrSignup = realLoginOrSignup;
});

const { port, mocks } = createTestToastPort();

const callbackSearch = (
  state: string,
  scope = GOOGLE_SCOPES_REQUIRED.join(" "),
) =>
  `?state=${encodeURIComponent(
    state,
  )}&code=auth-code&scope=${encodeURIComponent(scope)}`;

const writeIntent = (state: string, returnPath = "/week") => {
  writeProviderAuthorizationIntent("google", state, {
    intent: "signIn",
    returnPath,
    createdAt: Date.now(),
  });
};

describe("completeProviderAuthCallback (google)", () => {
  const completeAuthentication = mock();
  const navigate = mock();

  beforeEach(() => {
    window.history.replaceState(null, "", "/week");
    mocks.error.mockClear();
    registerToastPort(port);
    sessionStorage.clear();
    mockLoginOrSignup.mockClear();
    completeAuthentication.mockClear();
    navigate.mockClear();
    mockLoginOrSignup.mockResolvedValue({
      user: { emails: ["user@example.com"] },
    });
    resetMissingPermissionsStoreForTests();
  });

  it("finishes a saved Google sign-in intent and returns to the saved path", async () => {
    writeIntent("sign-in-state", "/week");

    await completeProviderAuthCallback({
      provider: "google",
      completeAuthentication,
      navigate,
      search: callbackSearch("sign-in-state"),
    });

    expect(mockLoginOrSignup).toHaveBeenCalledWith(
      expect.objectContaining({
        redirectURIInfo: expect.objectContaining({
          redirectURIQueryParams: expect.objectContaining({
            code: "auth-code",
            state: "sign-in-state",
          }),
        }),
        thirdPartyId: "google",
      }),
    );
    expect(completeAuthentication).toHaveBeenCalledWith({
      email: "user@example.com",
    });
    expect(mocks.error).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/week", { replace: true });
    expect(
      readProviderAuthorizationIntent("google", "sign-in-state"),
    ).toBeNull();
  });

  it("returns to Meet on exchange timeout without replaying the authorization", async () => {
    const state = "meet-signup-timeout";
    const returnPath = "/meetings";
    writeProviderAuthorizationIntent("google", state, {
      intent: "signIn",
      returnPath,
      createdAt: Date.now(),
      signupFlow: true,
    });
    mockLoginOrSignup.mockRejectedValueOnce(new OAuthExchangeTimeoutError());
    const trackOAuthSignupFailed = spyOn(
      oauthSignupFunnel,
      "trackOAuthSignupFailed",
    ).mockImplementation(() => undefined);
    try {
      await completeProviderAuthCallback({
        provider: "google",
        completeAuthentication,
        navigate,
        search: callbackSearch(state),
      });
      flushPendingShellToast();

      expect(mockLoginOrSignup).toHaveBeenCalledTimes(1);
      expect(completeAuthentication).not.toHaveBeenCalled();
      expect(readProviderAuthorizationIntent("google", state)).toBeNull();
      expect(navigate).toHaveBeenCalledWith(returnPath, { replace: true });
      expect(mocks.error).toHaveBeenCalledWith(
        "Sign-in took longer than expected. If you're not signed in, please try again.",
        expect.any(Object),
      );
      expect(trackOAuthSignupFailed).toHaveBeenCalledWith({
        provider: "google",
        reason: "oauth_exchange_timeout",
        providerError: undefined,
        step: "oauth_callback_returned",
        error: "oauth_exchange_timeout",
      });
    } finally {
      trackOAuthSignupFailed.mockRestore();
    }
  });

  it("opens the short Google scopes retry screen when scopes are short on log in", async () => {
    writeIntent("missing-scopes-state", "/week");

    await completeProviderAuthCallback({
      provider: "google",
      completeAuthentication,
      navigate,
      search: callbackSearch(
        "missing-scopes-state",
        GOOGLE_SCOPES_REQUIRED[0]!,
      ),
    });

    expect(mockLoginOrSignup).not.toHaveBeenCalled();
    expect(completeAuthentication).not.toHaveBeenCalled();
    expect(mocks.error).not.toHaveBeenCalled();
    const missingState = useMissingPermissionsStore.getState();
    expect(selectMissingPermissionsProvider(missingState)).toBe("google");
    // A log in that came back short gets the same one-click retry as signup,
    // but stays off the signup trial path.
    expect(selectMissingPermissionsSurface(missingState)).toBe(
      "google_signup_recovery",
    );
    expect(missingState.signupFlow).toBe(false);
    expect(navigate).toHaveBeenCalledWith("/week", { replace: true });
  });

  it("opens the Google signup scopes recovery screen when signup OAuth is short scopes", async () => {
    writeProviderAuthorizationIntent("google", "signup-missing-scopes", {
      intent: "signIn",
      returnPath: "/week",
      createdAt: Date.now(),
      signupFlow: true,
    });

    await completeProviderAuthCallback({
      provider: "google",
      completeAuthentication,
      navigate,
      search: callbackSearch(
        "signup-missing-scopes",
        GOOGLE_SCOPES_REQUIRED[0]!,
      ),
    });

    const missingState = useMissingPermissionsStore.getState();
    expect(selectMissingPermissionsSurface(missingState)).toBe(
      "google_signup_recovery",
    );
    expect(missingState.missingScopes).toEqual(
      GOOGLE_SCOPES_REQUIRED.filter(
        (scope) => scope !== GOOGLE_SCOPES_REQUIRED[0],
      ),
    );
    expect(missingState.signupFlow).toBe(true);
  });

  it("rejects a Google callback without a saved intent", async () => {
    spyOn(session, "doesSessionExist").mockResolvedValue(false);

    await completeProviderAuthCallback({
      provider: "google",
      completeAuthentication,
      navigate,
      search: callbackSearch("unknown-state"),
    });
    flushPendingShellToast();

    expect(mockLoginOrSignup).not.toHaveBeenCalled();
    expect(completeAuthentication).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith(
      "We couldn't connect your Google account. Please try again.",
      expect.any(Object),
    );
    expect(readProviderSignInError()).toBeNull();
    expect(navigate).toHaveBeenCalledWith("/week", { replace: true });
  });

  it("returns to the login form with the reason when the exchange fails", async () => {
    writeIntent("failed-exchange-state", "/week");
    mockLoginOrSignup.mockRejectedValueOnce(new Error("exchange failed"));

    await completeProviderAuthCallback({
      provider: "google",
      completeAuthentication,
      navigate,
      search: callbackSearch("failed-exchange-state"),
    });

    // A toast would stay hidden behind the login modal.
    expect(readProviderSignInError()).toBe(
      "We couldn't connect your Google account. Please try again.",
    );
    expect(navigate).toHaveBeenCalledWith("/week?auth=login", {
      replace: true,
    });
  });

  it("keeps login closed for a bare callback URL with no sign-in attempt", async () => {
    spyOn(session, "doesSessionExist").mockResolvedValue(false);

    await completeProviderAuthCallback({
      provider: "google",
      completeAuthentication,
      navigate,
      search: "",
    });

    expect(mockLoginOrSignup).not.toHaveBeenCalled();
    expect(readProviderSignInError()).toBeNull();
    expect(navigate).toHaveBeenCalledWith("/week", { replace: true });
  });

  it("ignores a stripped callback revisit when the user is already signed in", async () => {
    window.history.replaceState(null, "", "/auth/google/callback");
    spyOn(session, "doesSessionExist").mockResolvedValue(true);
    const trackOAuthSignupFailed = spyOn(
      oauthSignupFunnel,
      "trackOAuthSignupFailed",
    ).mockImplementation(() => undefined);

    await completeProviderAuthCallback({
      provider: "google",
      completeAuthentication,
      navigate,
      search: "",
    });

    expect(mockLoginOrSignup).not.toHaveBeenCalled();
    expect(completeAuthentication).not.toHaveBeenCalled();
    expect(mocks.error).not.toHaveBeenCalled();
    expect(trackOAuthSignupFailed).not.toHaveBeenCalled();
    trackOAuthSignupFailed.mockRestore();
    expect(navigate).toHaveBeenCalledWith("/week", { replace: true });
  });

  it("ignores a replayed callback when the user is already signed in", async () => {
    spyOn(session, "doesSessionExist").mockResolvedValue(true);
    const trackOAuthSignupFailed = spyOn(
      oauthSignupFunnel,
      "trackOAuthSignupFailed",
    ).mockImplementation(() => undefined);

    await completeProviderAuthCallback({
      provider: "google",
      completeAuthentication,
      navigate,
      search: callbackSearch("consumed-state"),
    });

    expect(mockLoginOrSignup).not.toHaveBeenCalled();
    expect(completeAuthentication).not.toHaveBeenCalled();
    expect(mocks.error).not.toHaveBeenCalled();
    expect(trackOAuthSignupFailed).not.toHaveBeenCalled();
    trackOAuthSignupFailed.mockRestore();
    expect(navigate).toHaveBeenCalledWith("/week", { replace: true });
  });
});
