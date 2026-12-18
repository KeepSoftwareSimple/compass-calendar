import { MICROSOFT_SCOPES } from "@core/providers/microsoft.scopes";
import { AuthError } from "@backend/common/errors/auth/auth.errors";
import { error } from "@backend/common/errors/handlers/error.handler";

const MICROSOFT_GRAPH_SCOPE_PREFIX = "https://graph.microsoft.com/";

// Sign-in scopes. Microsoft often leaves them out of the token response's
// `scope`, and the id token and refresh token already prove they were granted.
const MICROSOFT_OIDC_SCOPES = new Set([
  "openid",
  "profile",
  "email",
  "offline_access",
]);

/**
 * Checks the scopes in Microsoft's token response the way Microsoft writes
 * them: Graph scopes may be fully qualified or differ in case, and `scope` is
 * optional, meaning "everything requested" when absent. Returns Compass's own
 * spelling of the scopes, so capabilities derived downstream still match.
 */
export function grantedMicrosoftScopes(
  scope: string | null | undefined,
): string[] {
  const granted = new Set(
    (scope ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((value) =>
        value.toLowerCase().replace(MICROSOFT_GRAPH_SCOPE_PREFIX, ""),
      ),
  );
  const missing =
    granted.size > 0 &&
    MICROSOFT_SCOPES.some(
      (required) =>
        !MICROSOFT_OIDC_SCOPES.has(required) &&
        !granted.has(required.toLowerCase()),
    );
  if (missing) {
    throw error(
      AuthError.InadequatePermissions,
      "Microsoft Calendar permissions are required",
    );
  }
  return [...MICROSOFT_SCOPES];
}
