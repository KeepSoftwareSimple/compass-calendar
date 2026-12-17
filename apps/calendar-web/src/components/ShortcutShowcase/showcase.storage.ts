import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

export type ShortcutShowcaseOutcome = "finished" | "skipped";

export function markShortcutShowcaseSeen(
  outcome: ShortcutShowcaseOutcome,
): void {
  persistentBrowserStore.set(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE, "true");
  persistentBrowserStore.set(STORAGE_KEYS.SHORTCUT_SHOWCASE_OUTCOME, outcome);
}

export function readShortcutShowcaseOutcome(): ShortcutShowcaseOutcome | null {
  if (!persistentBrowserStore.isAvailable()) return null;
  const stored = persistentBrowserStore.get(
    STORAGE_KEYS.SHORTCUT_SHOWCASE_OUTCOME,
  );
  if (stored === "finished" || stored === "skipped") return stored;
  return null;
}

/** Drop the old auto-resume marker when practice is explicitly chosen. */
export function clearShowcaseProgress(): void {
  persistentBrowserStore.remove(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP);
}
