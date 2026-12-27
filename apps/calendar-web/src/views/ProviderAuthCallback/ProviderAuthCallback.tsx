import { useLocation, useParams, useRouter } from "@tanstack/react-router";
import { type ProviderKind } from "@core/types/sync/identity.contracts";
import { AuthApi } from "@web/api/auth.api";
import { AuthCallbackOverlay } from "@web/auth/callback/AuthCallbackOverlay";
import { reportAuthCallbackCrash } from "@web/auth/callback/report-auth-callback-crash";
import { resolveStaleProviderOAuthReplay } from "@web/auth/callback/resolve-stale-provider-oauth-replay";
import {
  oauthCallbackSearchHasParams,
  stripOAuthCallbackQueryFromHistory,
} from "@web/auth/callback/strip-oauth-callback-url";
import { useOneShotAuthCallback } from "@web/auth/callback/useOneShotAuthCallback";
import { useRedirectStaleProviderOAuthReplay } from "@web/auth/callback/useRedirectStaleProviderOAuthReplay";
import { useCompleteAuthentication } from "@web/auth/compass/hooks/useCompleteAuthentication";
import { trackGoogleOAuthScopesRecoverySucceeded } from "@web/auth/posthog/google-oauth-scopes-recovery-funnel";
import { trackOAuthSignupFailed } from "@web/auth/posthog/oauth-signup-funnel";
import { scheduleSignupCompleted } from "@web/auth/posthog/signup-completed-coordinator";
import { trackSignupStep } from "@web/auth/posthog/signup-funnel";
import { track } from "@web/auth/posthog/track";
import { completeProviderAuthorization } from "@web/auth/providers/authorization/complete-provider-authorization";
import {
  isSignInProviderKind,
  PROVIDER_AUTHORIZATION_ERROR_MESSAGE,
} from "@web/auth/providers/authorization/provider-authorization.constants";
import { consumeGoogleOAuthScopesRecoveryPending } from "@web/auth/providers/authorization/provider-authorization.storage";
import { setProviderSignInError } from "@web/auth/providers/authorization/provider-sign-in-error.store";
import { recordOAuthSignInCallbackLanding } from "@web/auth/providers/authorization/record-oauth-signin-callback-landing";
import { missingPermissionsActions } from "@web/auth/providers/missing-permissions.store";
import { DEFAULT_CALENDAR_ROUTE } from "@web/common/constants/routes";
import { showErrorToast } from "@web/common/utils/toast/error-toast.util";
import { queuePendingShellToast } from "@web/common/utils/toast/pending-shell-toast";
import { VIEW_TO_PARAM } from "@web/components/AuthModal/hooks/useAuthModal";

type CompleteAuthentication = ReturnType<typeof useCompleteAuthentication>;

function withLoginModalOpen(path: string): string {
  const url = new URL(path, "https://compass.invalid");
  url.searchParams.set("auth", VIEW_TO_PARAM.login);
  return `${url.pathname}${url.search}${url.hash}`;
}

type CompleteProviderAuthCallbackOptions = {
  provider: ProviderKind;
  completeAuthentication: CompleteAuthentication;
  navigate: (path: string, opts: { replace: true }) => void;
  search: string;
};

export async function completeProviderAuthCallback({
  provider,
  completeAuthentication,
  navigate,
  search,
}: CompleteProviderAuthCallbackOptions): Promise<void> {
  stripOAuthCallbackQueryFromHistory((path) =>
    navigate(path, { replace: true }),
  );

  const staleReturnPath = await resolveStaleProviderOAuthReplay({
    provider,
    search,
    pathname:
      typeof window !== "undefined" ? window.location.pathname : undefined,
  });
  if (staleReturnPath) {
    navigate(staleReturnPath, { replace: true });
    return;
  }

  // Before any branch: a user who came back from the provider is counted even
  // when the exchange below fails.
  recordOAuthSignInCallbackLanding(provider, search);

  const result = await completeProviderAuthorization({
    provider,
    authApi: AuthApi,
    completeAuthentication,
    search,
  });

  if (result.status === "failed") {
    trackOAuthSignupFailed({
      provider,
      reason: result.reason,
      providerError:
        result.error === "access_denied" ? result.error : undefined,
      step: "oauth_callback_returned",
      error: result.error,
    });
    // Cancelling is a choice, not a fault. An error toast for it reads as a
    // Compass failure and discourages the retry that would have worked.
    if (result.reason === "oauth_user_cancelled") {
      queuePendingShellToast({ variant: "info", message: result.message });
    } else if (result.reason === "oauth_missing_scopes") {
      const missingScopes = result.missingScopes ?? [];
      // Every Google sign-in that comes back short on calendar scopes, from
      // signup or log in, gets the short one-click retry. Other providers
      // keep the per-permission explainer.
      if (provider === "google" && missingScopes.length > 0) {
        missingPermissionsActions.openGoogleSignupRecovery(missingScopes, {
          signupFlow: result.signupFlow === true,
        });
      } else {
        // Unchecking a permission on the consent screen deserves an
        // explanation and a one-click retry, not a toast.
        missingPermissionsActions.open(provider);
      }
    } else if (
      result.reason === "oauth_exchange_timeout" ||
      result.reason === "oauth_missing_intent" ||
      !oauthCallbackSearchHasParams(search)
    ) {
      // A timed-out exchange may still have finished, and a callback with no
      // saved intent or no params is usually a replay, bookmark or history
      // entry, so none of these puts login in front of someone who could
      // already be signed in.
      queuePendingShellToast({ variant: "error", message: result.message });
    } else {
      // Back on the login form with the reason, so a failed sign-in never
      // looks like a silent return to login.
      setProviderSignInError(result.message);
      navigate(withLoginModalOpen(result.returnPath), { replace: true });
      return;
    }
  } else {
    if (consumeGoogleOAuthScopesRecoveryPending()) {
      trackGoogleOAuthScopesRecoverySucceeded();
    }
    if (result.isNewUser) {
      scheduleSignupCompleted(provider);
      track("calendar_connected", { source: `signup_${provider}` });
      trackSignupStep("calendar_connected", { method: provider });
    } else {
      track("login_completed", { method: provider });
    }
  }

  navigate(result.returnPath, { replace: true });
}

export function ProviderAuthCallbackView() {
  const { provider: providerParam } = useParams({ strict: false });
  const location = useLocation();
  const router = useRouter();
  const completeAuthentication = useCompleteAuthentication();
  useRedirectStaleProviderOAuthReplay(
    providerParam && isSignInProviderKind(providerParam)
      ? providerParam
      : "google",
    Boolean(providerParam && isSignInProviderKind(providerParam)),
  );

  useOneShotAuthCallback(() => {
    if (!providerParam || !isSignInProviderKind(providerParam)) {
      showErrorToast("We couldn't finish signing you in. Please try again.");
      router.history.replace(DEFAULT_CALENDAR_ROUTE);
      return;
    }

    // The storage reads inside swallow their own errors today, so this catch
    // is a backstop rather than a fix for a reproduced case, but the failure
    // mode it guards (see `useOneShotAuthCallback`) is unrecoverable.
    completeProviderAuthCallback({
      provider: providerParam,
      completeAuthentication,
      navigate: (path) => router.history.replace(path),
      search: location.searchStr,
    }).catch(
      reportAuthCallbackCrash({
        method: providerParam,
        errorMessage: PROVIDER_AUTHORIZATION_ERROR_MESSAGE,
        replace: (path) => router.history.replace(path),
      }),
    );
  });

  return <AuthCallbackOverlay />;
}
