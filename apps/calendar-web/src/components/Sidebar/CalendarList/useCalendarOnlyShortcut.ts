import { type Calendar } from "@core/types/calendar.contracts";
import { isEventFormOpen } from "@web/events/stores/draft.store";
import { digitPickIndex } from "@web/shortcuts/digit-pick.util";
import { isFloatingLayerOpen } from "@web/shortcuts/floating-layer";
import { useModHoldHintShortcut } from "@web/shortcuts/mod-hold/useModHoldHintShortcut";
import { isEventJumpActive } from "@web/shortcuts/shift-hint/event-jump.store";
import { recordHandledShortcutInvocation } from "@web/shortcuts/tips/shortcut-telemetry";
import { isEditSequenceArmed } from "@web/shortcuts/useEditSequenceShortcut";

/**
 * "Only this calendar" from anywhere: Shift+digit picks the calendar at that
 * position in the sidebar (all accounts, top to bottom), and holding Shift
 * reveals each row's key. Shift+digit never types a time (typed-time
 * creation ignores shifted digits), so the two features never compete.
 * Event jump mode keeps its own Shift keys, and forms and menus own the
 * keyboard while open.
 */
export function useCalendarOnlyShortcut({
  calendars,
  enabled,
  onPick,
}: {
  /** Rows in sidebar order; index 0 is Shift+1. */
  calendars: readonly Calendar[];
  enabled: boolean;
  onPick: (calendar: Calendar) => void;
}): { areOnlyKeysVisible: boolean } {
  const { areHintsVisible } = useModHoldHintShortcut({
    enabled,
    modifier: "Shift",
    onModChord: (event) => {
      if (
        isEventFormOpen() ||
        isFloatingLayerOpen() ||
        isEventJumpActive() ||
        isEditSequenceArmed()
      ) {
        return false;
      }
      const index = digitPickIndex(event);
      const calendar = index === null ? undefined : calendars[index];
      if (!calendar) return false;
      onPick(calendar);
      recordHandledShortcutInvocation("focus-calendar-only");
      return true;
    },
  });
  return { areOnlyKeysVisible: areHintsVisible };
}
