import { type ProviderKind } from "@core/types/sync/identity.contracts";

/** OAuth provider that gets the signup primary CTA on welcome screen 3. */
export function welcomeSignupPrimaryProvider(
  available: readonly ProviderKind[],
): ProviderKind | null {
  if (available.includes("google")) return "google";
  return available[0] ?? null;
}

/** Calendar is free; no trial countdown or payment method is required. */
export const FREE_CALENDAR_SIGNUP_TERMS = "Free Calendar. No card required.";
