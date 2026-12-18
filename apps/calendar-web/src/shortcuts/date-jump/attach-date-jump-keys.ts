import { isEditableKeyboardTarget } from "@web/common/utils/form/form.util";
import { isAppLocked } from "@web/shortcuts/app-lock";
import { isFloatingLayerOpen } from "@web/shortcuts/floating-layer";

const MODIFIER_KEYS = new Set(["Shift", "Meta", "Control", "Alt", "AltGraph"]);

/**
 * While a date jump is active, owns the keyboard wherever focus sits, in the
 * capture phase: keys pressed with focus on the page body never reach a
 * view's own key handler. Digits go to `onDigit`; Esc or a second f exit;
 * any other key or a click leaves the mode and keeps its usual meaning.
 * Returns the cleanup.
 */
export function attachDateJumpKeys({
  onDigit,
  onExit,
  onLeave,
}: {
  onDigit: (digit: string) => void;
  onExit: () => void;
  onLeave: () => void;
}): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing || MODIFIER_KEYS.has(event.key)) return;
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      isEditableKeyboardTarget(event) ||
      isAppLocked() ||
      isFloatingLayerOpen()
    ) {
      onLeave();
      return;
    }
    const key = event.key.toLowerCase();
    const isExit = key === "escape" || (key === "f" && !event.shiftKey);
    const isDigit = /^[0-9]$/.test(key);
    if (!isExit && !isDigit) {
      onLeave();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (isExit) onExit();
    else onDigit(key);
  };
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("pointerdown", onLeave, true);
  return () => {
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("pointerdown", onLeave, true);
  };
}
