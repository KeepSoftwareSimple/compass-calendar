import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";

/**
 * After a copy: the shortcut that reopens the picks, so copying isn't final.
 * Touch devices have no keyboard, so they get the first sentence only.
 */
export function CopiedAvailabilityToast() {
  return (
    <span>
      Copied availability.{" "}
      <span className="inline-flex pointer-coarse:hidden items-center gap-1">
        Press
        <ShortcutKeys
          announce
          keys={APP_SHORTCUT_BINDINGS.otherShareAvailability.hotkey}
        />
        to change it.
      </span>
    </span>
  );
}
