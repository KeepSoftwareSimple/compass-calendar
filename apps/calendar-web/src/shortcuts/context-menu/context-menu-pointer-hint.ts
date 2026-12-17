import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { pulseClickTaughtShortcut } from "@web/shortcuts/pointer-intent/pulseClickTaughtShortcut";

let skipPointerHintForNextContextMenu = false;

/** Set before the event-menu shortcut dispatches a synthetic contextmenu. */
export const markKeyboardContextMenuDispatch = (): void => {
  skipPointerHintForNextContextMenu = true;
};

const consumeKeyboardContextMenuSkip = (): boolean => {
  if (!skipPointerHintForNextContextMenu) return false;
  skipPointerHintForNextContextMenu = false;
  return true;
};

export const resetContextMenuPointerHintForTests = (): void => {
  skipPointerHintForNextContextMenu = false;
};

/** Teach the event-menu key once per session on pointer right-click. */
export function maybePulseContextMenuOpenedByPointer(
  pathname = globalThis.location?.pathname ?? "/",
): void {
  if (consumeKeyboardContextMenuSkip()) return;
  pulseClickTaughtShortcut("edit-menu", {
    pathname,
    shortcutKey: [...APP_SHORTCUT_BINDINGS.editMenuPointerKeycaps],
  });
}
