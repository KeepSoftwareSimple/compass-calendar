import { useCallback } from "react";
import { type CalendarId } from "@core/types/domain-primitives";
import { startOfCivilDay } from "@core/util/date/civil-day";
import dayjs from "@core/util/date/dayjs";
import { isWriteLockedAtIntent } from "@web/billing/billing-write-lock";
import {
  createAlldayDraft,
  startTimedDraftAt,
  timedDraftEnd,
} from "@web/common/utils/draft/draft.util";
import { useDraftStore } from "@web/events/stores/draft.store";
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
    (target: EmptyGridPointerTarget) => {
      if (
        isAppLocked() ||
        isWriteLockedAtIntent() ||
        useDraftStore.getState().gridDraft
      )
        return false;
      if (calendarsPending && !defaultCalendarId) return false;
      const calendarId = resolveColumn
        ? resolveColumn(target.columnKey)
        : defaultCalendarId;
      if (calendarId === false) return false;

      const timeZone = getEffectiveTimeZone();
      if (target.kind === "allday-slot") {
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
