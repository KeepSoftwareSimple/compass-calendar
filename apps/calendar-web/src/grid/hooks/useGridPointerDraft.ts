import { useCallback } from "react";
import { type CalendarId, EventIdSchema } from "@core/types/domain-primitives";
import { startOfCivilDay } from "@core/util/date/civil-day";
import dayjs, { type Dayjs } from "@core/util/date/dayjs";
import {
  availabilityActions,
  isPickingAvailability,
} from "@web/availability/availability.store";
import { isWriteLockedAtIntent } from "@web/billing/billing-write-lock";
import { type GridEvent } from "@web/common/types/web.event.types";
import {
  createAlldayDraft,
  startTimedDraftAt,
  timedDraftEnd,
} from "@web/common/utils/draft/draft.util";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import {
  allDayGridSchedule,
  createGridEventDraft,
} from "@web/events/grid-event-draft.adapter";
import { draftActions, useDraftStore } from "@web/events/stores/draft.store";
import { type GridPointerSlot } from "@web/grid/interaction/pointer-schedule";
import { isAppLocked } from "@web/shortcuts/app-lock";
import {
  eventJumpActions,
  isEventJumpActive,
} from "@web/shortcuts/shift-hint/event-jump.store";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { type EmptyGridPointerTarget } from "@web/views/Week/pointer-intent/grid-pointer-target";

export function useGridPointerDraft(
  defaultCalendarId: CalendarId | null,
  calendarsPending: boolean,
  resolveColumn?: (key: string | undefined) => CalendarId | null | false,
) {
  return useCallback(
    (
      target: EmptyGridPointerTarget | GridPointerSlot,
      range?: Pick<GridEvent, "startDate" | "endDate" | "isAllDay">,
    ) => {
      if (isAppLocked()) return false;
      if (isPickingAvailability()) return offerPointerTime(target, range);
      if (isWriteLockedAtIntent() || useDraftStore.getState().gridDraft)
        return false;
      if (calendarsPending && !defaultCalendarId) return false;
      const calendarId = resolveColumn
        ? resolveColumn("row" in target ? target.key : target.columnKey)
        : defaultCalendarId;
      if (calendarId === false) return false;

      const timeZone = getEffectiveTimeZone();
      if ("row" in target) {
        if (!range?.startDate || !range.endDate) return false;
        if (range.isAllDay) {
          const schedule = allDayGridSchedule(range.startDate, range.endDate);
          const draft = createGridEventDraft(
            schedule,
            EventIdSchema.parse(createObjectIdString()),
            calendarId,
          );
          draftActions.startGridDraft({ activity: "gridClick", draft });
        } else {
          startTimedDraftAt(
            range.startDate,
            range.endDate,
            "gridClick",
            calendarId,
          );
        }
      } else if (target.kind === "allday-slot") {
        createAlldayDraft(
          startOfCivilDay(target.date, timeZone),
          "gridClick",
          calendarId,
        );
      } else {
        if (!target.intent.start) return false;
        const start = dayjs(target.intent.start).tz(timeZone);
        startTimedDraftAt(
          start.format(),
          timedDraftEnd(start).format(),
          "gridClick",
          calendarId,
        );
      }
      eventJumpActions.setPointerDraftIntent(null);
      if (isEventJumpActive()) eventJumpActions.setActive(false);
      return true;
    },
    [calendarsPending, defaultCalendarId, resolveColumn],
  );
}

/**
 * While picking availability, a drag on the timed grid offers that span and
 * a click offers an hour from the clicked slot. All-day picks are ignored.
 */
function offerPointerTime(
  target: EmptyGridPointerTarget | GridPointerSlot,
  range?: Pick<GridEvent, "startDate" | "endDate" | "isAllDay">,
): boolean {
  let start: Dayjs | null = null;
  let end: Dayjs | null = null;
  if ("row" in target) {
    if (!range?.startDate || !range.endDate || range.isAllDay) return false;
    start = dayjs(range.startDate);
    end = dayjs(range.endDate);
  } else if (target.kind !== "allday-slot" && target.intent.start) {
    start = dayjs(target.intent.start).tz(getEffectiveTimeZone());
    end = timedDraftEnd(start);
  }
  if (!start || !end?.isAfter(start)) return false;
  availabilityActions.add({
    start: start.toISOString(),
    end: end.toISOString(),
  });
  eventJumpActions.setPointerDraftIntent(null);
  return true;
}
