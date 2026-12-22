import {
  type GoogleConnectErrorResponse,
  GoogleConnectErrorResponseSchema,
} from "@core/types/auth.types";
import { type ProviderKind } from "@core/types/sync/identity.contracts";
import { type ApiError } from "@web/api/api.types";
import { OAuthExchangeTimeoutError } from "@web/api/auth.api";
import { type SignupFailureReason } from "@web/auth/posthog/signup-funnel";
import { DEFAULT_CALENDAR_ROUTE } from "@web/common/constants/routes";
import {
  GOOGLE_AUTHORIZATION_ERROR_MESSAGE,
  PROVIDER_AUTH_CANCELLED_MESSAGE,
  PROVIDER_AUTH_SCOPES_REQUIRED,
  PROVIDER_AUTHORIZATION_ERROR_MESSAGE,
} from "./provider-authorization.constants";
import {
  clearProviderAuthorizationIntent,
  markGoogleAuthNeedsConsentRetry,
  readProviderAuthorizationIntent,
} from "./provider-authorization.storage";
import {
  buildProviderAuthCallbackUrl,
  buildProviderAuthCodePayload,
  type ProviderAuthCodeRequest,
} from "./provider-authorization.util";

type CompleteAuthentication = (input: {
  email?: string;
  onComplete?: () => void;
}) => Promise<void>;

export type ProviderAuthorizationAuthAdapter = {
  loginOrSignup(data: ProviderAuthCodeRequest): Promise<{
    createdNewRecipeUser: boolean;
    user: { emails?: string[] };
  }>;
};

export type CompleteProviderAuthorizationOptions = {
  provider: ProviderKind;
  authApi: ProviderAuthorizationAuthAdapter;
  completeAuthentication: CompleteAuthentication;
  search: string;
};

export type CompleteProviderAuthorizationResult =
  | {
      returnPath: string;
      status: "completed";
      isNewUser: boolean;
    }
  | {
      message: string;
      returnPath: string;
      status: "failed";
      /** Why it failed, so the callback can both report and count it. */
      reason: SignupFailureReason;
      /** The underlying error, so `signup_failed` never ships with it empty. */
      error: string;
      missingScopes?: readonly string[];
      signupFlow?: boolean;
    };

const AUTHORIZATION_ERROR_MESSAGE: Record<ProviderKind, string> = {
  google: GOOGLE_AUTHORIZATION_ERROR_MESSAGE,
  microsoft: PROVIDER_AUTHORIZATION_ERROR_MESSAGE,
  apple: PROVIDER_AUTHORIZATION_ERROR_MESSAGE,
};

const CONSENT_RETRY_ERROR_CODES_BY_PROVIDER: Partial<
  Record<ProviderKind, ReadonlySet<string>>
> = {
  google: new Set(["GOOGLE_REFRESH_TOKEN_MISSING"]),
};

const fail = (
  provider: ProviderKind,
  reason: SignupFailureReason,
  returnPath: string = DEFAULT_CALENDAR_ROUTE,
  message = AUTHORIZATION_ERROR_MESSAGE[provider],
  error: string = reason,
  extras: {
    missingScopes?: readonly string[];
    signupFlow?: boolean;
  } = {},
): CompleteProviderAuthorizationResult => ({
  message,
  reason,
  returnPath,
  status: "failed",
  error,
  ...extras,
});

const getApiError = (error: unknown): ApiError | undefined => {
  if (typeof error !== "object" || error === null || !("response" in error)) {
    return undefined;
  }

  return error as ApiError;
};

const parseGoogleConnectError = (
  error: unknown,
): GoogleConnectErrorResponse | undefined => {
  const data = getApiError(error)?.response?.data;
  const parsed = GoogleConnectErrorResponseSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
};

export async function completeProviderAuthorization({
  provider,
  authApi,
  completeAuthentication,
  search,
}: CompleteProviderAuthorizationOptions): Promise<CompleteProviderAuthorizationResult> {
  const params = new URLSearchParams(search);
  const state = params.get("state");

  if (!state) {
    return fail(provider, "oauth_missing_state");
  }

  const savedIntent = readProviderAuthorizationIntent(provider, state);
  clearProviderAuthorizationIntent(provider, state);
  const returnPath = savedIntent?.returnPath ?? DEFAULT_CALENDAR_ROUTE;

  // Declining at the consent screen is its own outcome. Reported separately
  // so it stops inflating the generic-error count, and so the callback can
  // show calm copy instead of an error toast.
  if (params.get("error") === "access_denied") {
    return fail(
      provider,
      "oauth_user_cancelled",
      returnPath,
      PROVIDER_AUTH_CANCELLED_MESSAGE,
      "access_denied",
    );
  }

  if (!savedIntent) {
    return fail(provider, "oauth_missing_intent", returnPath);
  }

  const providerError = params.get("error");
  if (providerError) {
    return fail(
      provider,
      "oauth_exchange_failed",
      returnPath,
      undefined,
      providerError,
    );
  }

  const code = params.get("code");

  if (!code) {
    return fail(provider, "oauth_missing_code", returnPath);
  }

  const requiredScopes = PROVIDER_AUTH_SCOPES_REQUIRED[provider];
  const grantedScopes = new Set((params.get("scope") ?? "").split(" "));
  const missingScopes = requiredScopes.filter(
    (scope) => !grantedScopes.has(scope),
  );

  if (missingScopes.length > 0) {
    // The message is no longer shown as a toast: the missing-permissions
    // modal explains this failure instead, so this falls through to the
    // default per-provider message that other callers still read.
    return fail(
      provider,
      "oauth_missing_scopes",
      returnPath,
      undefined,
      `missing_scopes:${missingScopes.join(",")}`,
      {
        missingScopes,
        signupFlow: savedIntent.signupFlow === true,
      },
    );
  }

  const payload = buildProviderAuthCodePayload({
    provider,
    code,
    scope: params.get("scope") ?? undefined,
    state,
    redirectUri: buildProviderAuthCallbackUrl(provider),
  });

  try {
    const result = await authApi.loginOrSignup(payload);
    await completeAuthentication({
      email: result.user.emails?.[0],
    });

    return {
      returnPath,
      status: "completed",
      isNewUser: result.createdNewRecipeUser,
    };
  } catch (error) {
    if (error instanceof OAuthExchangeTimeoutError) {
      return fail(
        provider,
        "oauth_exchange_timeout",
        returnPath,
        "Sign-in took longer than expected. If you're not signed in, please try again.",
      );
    }
    const parsedError = parseGoogleConnectError(error);
    const consentRetryCodes = CONSENT_RETRY_ERROR_CODES_BY_PROVIDER[provider];

    if (parsedError?.code && consentRetryCodes?.has(parsedError.code)) {
      markGoogleAuthNeedsConsentRetry();
    }

    if (parsedError?.message) {
      return fail(
        provider,
        "oauth_exchange_failed",
        returnPath,
        parsedError.message,
        parsedError.code ?? parsedError.message,
      );
    }

    return fail(
      provider,
      "oauth_exchange_failed",
      returnPath,
      undefined,
      error instanceof Error ? error.message : String(error),
    );
  }
}
