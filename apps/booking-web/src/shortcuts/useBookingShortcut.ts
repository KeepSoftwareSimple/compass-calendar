import { type UseHotkeyTarget, useHotkey } from "@tanstack/react-hotkeys";
import { isHigherEscapeOwner } from "@web/shortcuts/escape-ownership";

type BookingShortcutOptions = {
  enabled?: boolean;
  ignoreInputs?: boolean;
  target?: UseHotkeyTarget;
};

export function useBookingShortcut(
  key: "Escape",
  handler: (event: KeyboardEvent) => void,
  options: BookingShortcutOptions = {},
) {
  useHotkey(
    key,
    (event) => {
      if (isHigherEscapeOwner()) {
        return;
      }
      handler(event);
    },
    {
      enabled: options.enabled ?? true,
      ignoreInputs: options.ignoreInputs ?? true,
      ...(options.target !== undefined ? { target: options.target } : {}),
    },
  );
}
