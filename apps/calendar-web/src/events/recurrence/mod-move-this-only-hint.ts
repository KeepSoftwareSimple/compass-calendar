import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

/**
 * Holding Mod while moving one repeat (mouse or keyboard) changes only that
 * occurrence and skips the "Apply to series?" ask. The ask's toast carries a
 * one-line hint about it until the user has used the gesture once.
 */
export const hasLearnedModMoveThisOnly = (): boolean =>
  persistentBrowserStore.get(STORAGE_KEYS.MOD_MOVE_THIS_ONLY_LEARNED) ===
  "true";

export const noteModMoveThisOnlyUsed = (): void => {
  if (hasLearnedModMoveThisOnly()) return;
  persistentBrowserStore.set(STORAGE_KEYS.MOD_MOVE_THIS_ONLY_LEARNED, "true");
};
