import { type FocusEvent, type KeyboardEvent, useState } from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import {
  digitPickIndex,
  digitPickOwnerAttrs,
  PICK_KEY_LABELS,
} from "@web/shortcuts/digit-pick.util";
import { recordHandledShortcutInvocation } from "@web/shortcuts/tips/shortcut-telemetry";
import { useHoverShiftDigitPick } from "@web/shortcuts/useHoverShiftDigitPick";

/**
 * Digit-pick for a calendar-account section: 1-9, 0, -, = map to the first
 * 12 rows. Chips and aria-keyshortcuts follow `focusedWithin`.
 * Shift+digit asks for "only this calendar" (`only: true`); the same
 * Shift+digit again shows all enabled calendars. Shift+digit also works while
 * the pointer is over the section, where the Only tooltip teaches it.
 *
 * The section is marked as the bare-digit owner so the grid's typed-time
 * creation (a capture-phase document listener that would otherwise win)
 * leaves digits pressed inside it alone. Everything else stays global:
 * `c` still creates, `h` still enters jump mode, Mod+digit still page-jumps.
 */
export function useCalendarDigitPick({
  calendars,
  onPick,
}: {
  calendars: readonly Calendar[];
  onPick: (calendar: Calendar, options: { only: boolean }) => void;
}) {
  const [focusedWithin, setFocusedWithin] = useState(false);
  const [hovered, setHovered] = useState(false);

  const pick = (index: number, only: boolean): boolean => {
    const calendar = calendars[index];
    if (!calendar) return false;
    onPick(calendar, { only });
    recordHandledShortcutInvocation(
      only ? "focus-calendar-only" : "focus-calendar-digit",
    );
    return true;
  };

  useHoverShiftDigitPick(hovered && !focusedWithin, (index) =>
    pick(index, true),
  );

  const sectionProps = {
    ...digitPickOwnerAttrs(),
    onFocus: () => setFocusedWithin(true),
    onBlur: (event: FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (next instanceof Node && event.currentTarget.contains(next)) return;
      setFocusedWithin(false);
    },
    onPointerEnter: () => setHovered(true),
    onPointerLeave: () => setHovered(false),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const index = digitPickIndex(event);
      if (index === null || !pick(index, event.shiftKey)) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };

  /** The row's digit whether or not the section has focus (for tooltips). */
  const rowKeyFor = (index: number): string | undefined =>
    PICK_KEY_LABELS[index];
  const pickKeyFor = (index: number) =>
    focusedWithin ? rowKeyFor(index) : undefined;

  return { focusedWithin, pickKeyFor, rowKeyFor, sectionProps };
}
