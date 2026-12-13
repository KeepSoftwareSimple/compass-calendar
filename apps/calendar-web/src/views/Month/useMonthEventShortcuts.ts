import { type RefObject, useMemo } from "react";
import { type Dayjs } from "@core/util/date/dayjs";
import { type GridEvent } from "@web/common/types/web.event.types";
import { type FocusableGridEventTarget } from "@web/grid/shortcuts/focus-adjacent-grid-event";
import { useGridEventEditShortcuts } from "@web/grid/shortcuts/useGridEventEditShortcuts";
import { useGridEventFormFieldSequences } from "@web/grid/shortcuts/useGridEventFormFieldSequences";
import { type MonthOccurrence } from "@web/views/Month/month-occurrences";

export const MONTH_NUDGE_EVENT = "compass:month-nudge";

export function useMonthEventShortcuts({
  gridRef,
  agendaRef,
  occurrences,
  selected,
}: {
  gridRef: RefObject<HTMLDivElement | null>;
  agendaRef: RefObject<HTMLElement | null>;
  occurrences: ReadonlyMap<string, readonly MonthOccurrence[]>;
  selected: Dayjs;
}) {
  const { allDayEvents, timedEvents, byId } = useMemo(() => {
    const byId = new Map<string, GridEvent>();
    const allDayEvents: GridEvent[] = [];
    const timedEvents: GridEvent[] = [];
    for (const items of occurrences.values()) {
      for (const { id, event } of items) {
        if (byId.has(id)) continue;
        byId.set(id, event);
        (event.isAllDay ? allDayEvents : timedEvents).push(event);
      }
    }
    return { allDayEvents, timedEvents, byId };
  }, [occurrences]);

  const getFocused = (): FocusableGridEventTarget | null => {
    const active = document.activeElement;
    if (
      !(active instanceof HTMLElement) ||
      !(
        gridRef.current?.contains(active) || agendaRef.current?.contains(active)
      )
    )
      return null;
    const element = active.closest<HTMLElement>(
      "[data-month-interaction-event-id]",
    );
    if (!element) return null;
    const eventId = element.dataset.monthInteractionEventId;
    if (!eventId) return null;
    const event = byId.get(eventId);
    return event
      ? { element, eventId, eventType: event.isAllDay ? "all-day" : "timed" }
      : null;
  };
  const targeting = {
    getFocused,
    getFocusedNavigable: getFocused,
    listNavigable: () => [],
    focus: ({ element }: FocusableGridEventTarget) => element.focus(),
  };
  useGridEventEditShortcuts({
    allDayEvents,
    timedEvents,
    targeting,
    getPasteTargetDay: () => selected,
    dayBoundary: { kind: "follow", onCrossed: () => {} },
    repositionDraftByKey: () => false,
    calendarSurface: {
      ownsSidebarFocus: () =>
        Boolean(agendaRef.current?.contains(document.activeElement)),
      ownsCursorArrows: true,
      onNudgeApplied: (event) => {
        window.dispatchEvent(
          new CustomEvent<GridEvent>(MONTH_NUDGE_EVENT, { detail: event }),
        );
      },
    },
  });
  useGridEventFormFieldSequences({ allDayEvents, timedEvents, targeting });
}
