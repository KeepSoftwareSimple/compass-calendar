import { type z } from "zod/v4";
import { type ReflectionPreferencesResponseSchema } from "@core/types/life-preferences.contracts";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

type ReflectionPreferencesResponse = z.infer<
  typeof ReflectionPreferencesResponseSchema
>;

/** Ask only people who have never decided: not opted in, not paused. */
export function shouldInviteToReflections(
  response: ReflectionPreferencesResponse,
): boolean {
  return (
    response.available && !response.preferences?.enabled && !response.paused
  );
}

export function hasDismissedReflectionInvite(): boolean {
  // Fail closed: without storage a dismissal would not stick.
  if (!persistentBrowserStore.isAvailable()) return true;
  return (
    persistentBrowserStore.get(STORAGE_KEYS.REFLECTION_INVITE_DISMISSED) ===
    "true"
  );
}

export function markReflectionInviteDismissed(): void {
  persistentBrowserStore.set(STORAGE_KEYS.REFLECTION_INVITE_DISMISSED, "true");
}
