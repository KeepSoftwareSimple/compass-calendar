import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import {
  clearShowcaseProgress,
  markShortcutShowcaseSeen,
  readShortcutShowcaseOutcome,
} from "@web/components/ShortcutShowcase/showcase.storage";
import { afterEach, describe, expect, it } from "bun:test";

describe("showcase progress storage", () => {
  afterEach(() => {
    persistentBrowserStore.remove(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP);
    persistentBrowserStore.remove(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE);
    persistentBrowserStore.remove(STORAGE_KEYS.SHORTCUT_SHOWCASE_OUTCOME);
  });

  it("clears a legacy auto-resume marker", () => {
    persistentBrowserStore.set(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP, "create");
    clearShowcaseProgress();
    expect(
      persistentBrowserStore.get(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP),
    ).toBeNull();
  });

  it("persists finished and skipped outcomes", () => {
    markShortcutShowcaseSeen("finished");
    expect(readShortcutShowcaseOutcome()).toBe("finished");

    markShortcutShowcaseSeen("skipped");
    expect(readShortcutShowcaseOutcome()).toBe("skipped");
  });
});
