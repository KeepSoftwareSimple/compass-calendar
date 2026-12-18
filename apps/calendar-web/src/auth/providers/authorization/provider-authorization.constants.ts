import { GOOGLE_SCOPES } from "@core/providers/google.scopes";
import {
  type ProviderKind,
  ProviderKindSchema,
} from "@core/types/sync/identity.contracts";

export const PROVIDER_AUTH_INTENT_STORAGE_PREFIX =
  "compass.providerAuthorizationIntent";
/**
 * How long a sign-in may spend at the provider before the callback stops
 * trusting the saved intent. Creating a Microsoft account, verifying an email
 * or passing MFA can take well over ten minutes, and the old ten-minute limit
 * turned those finished sign-ups into "couldn't finish signing you in". The
 * intent lives in this tab's sessionStorage and is single use, so a longer
 * window keeps the state check intact.
 */
export const PROVIDER_AUTH_INTENT_MAX_AGE_MS = 60 * 60 * 1000;

export const GOOGLE_AUTH_INTENT_STORAGE_PREFIX =
  "compass.googleAuthorizationIntent";

export const PROVIDER_AUTH_SCOPES_REQUIRED: Record<
  ProviderKind,
  readonly string[]
> = {
  google: GOOGLE_SCOPES,
  // Microsoft's authorization response carries only `code` and `state`, never
  // `scope`, so a callback check would reject every Microsoft sign-in. The
  // backend checks the scopes in Microsoft's token response instead.
  microsoft: [],
  apple: [],
};

export const PROVIDER_AUTHORIZATION_ERROR_MESSAGE =
  "We couldn't finish signing you in. Please try again.";

export const GOOGLE_AUTHORIZATION_ERROR_MESSAGE =
  "We couldn't connect your Google account. Please try again.";

/**
 * Cancelling at the provider's consent screen is a choice, not a crash. It
 * used to share the generic authorization error, which read as a Compass
 * failure and gave no hint that trying again was all it took.
 */
export const PROVIDER_AUTH_CANCELLED_MESSAGE =
  "No problem, nothing was connected. You can sign in anytime.";

export function isSignInProviderKind(value: string): value is ProviderKind {
  return ProviderKindSchema.safeParse(value).success;
}

export function providerAuthCallbackPath(kind: ProviderKind): string {
  return `/auth/${kind}/callback`;
}

/** Backend-only path (proxied on staging/production) for OAuth callback telemetry. */
export function providerAuthCallbackTelemetryPath(kind: ProviderKind): string {
  return `/api/auth/${kind}/callback`;
}
