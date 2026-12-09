import { useEffect, useRef } from "react";
import { isEditableKeyboardTarget } from "@web/common/utils/form/form.util";
import {
  digitPickIndex,
  isDigitPickOwnerTarget,
} from "@web/shortcuts/digit-pick.util";

/**
 * Shift+digit for a digit-pick widget the pointer is over but focus is not
 * in (the sidebar calendar lists, whose Only tooltip teaches Shift+digit on
 * hover). `onPick` gets the 0-based row index and returns whether it handled
 * the key. Window capture runs before the grid's document capture listener,
 * so a handled key never reaches typed-time creation. Bare digits are left
 * alone so typed times still work with the pointer resting on the list.
 */
export function useHoverShiftDigitPick(
  enabled: boolean,
  onPick: (index: number, event: KeyboardEvent) => boolean,
): void {
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.defaultPrevented) return;
      if (isEditableKeyboardTarget(event) || isDigitPickOwnerTarget(event)) {
        return;
      }
      const index = digitPickIndex(event);
      if (index === null || !onPickRef.current(index, event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled]);
}
