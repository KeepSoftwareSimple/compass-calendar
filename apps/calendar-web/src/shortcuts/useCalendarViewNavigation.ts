import { useLocation, useNavigate } from "@tanstack/react-router";
import dayjs from "@core/util/date/dayjs";
import { queryClient } from "@web/api/query-client";
import { ROOT_ROUTES } from "@web/common/constants/routes";
import { getFocusedCalendarEvent } from "@web/common/utils/event/event.util";
import { findEventInCache } from "@web/events/queries/event.query.cache";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { useViewStore } from "@web/events/stores/view.store";
import { useEventJumpStore } from "@web/shortcuts/shift-hint/event-jump.store";
import {
  LIFE_SHORTCUT,
  VIEW_SHORTCUTS,
  type ViewName,
} from "@web/shortcuts/shortcuts.constants";
import {
  calendarDateInEffectiveTimeZone,
  inEffectiveTimeZone,
  nowInEffectiveTimeZone,
} from "@web/timezone/in-time-zone";
import { weekViewDateString } from "@web/views/Week/util/week-window.util";

const DATE_FORMAT = dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT;

export function useCalendarViewNavigation() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const source = useEventRepositorySource();

  return (view: ViewName) => {
    if (view === "life") return navigate({ to: LIFE_SHORTCUT.route });
    const monthDate = pathname.startsWith(`${ROOT_ROUTES.MONTH}/`)
      ? pathname.slice(ROOT_ROUTES.MONTH.length + 1)
      : null;
    const to = VIEW_SHORTCUTS[view].route;
    if (pathname === to || pathname.startsWith(`${to}/`)) return;
    if (view === "day" && monthDate) {
      return navigate({
        to: ROOT_ROUTES.DAY_DATE,
        params: { dateString: monthDate },
      });
    }
    if (view === "week" && monthDate) {
      return navigate({
        to: ROOT_ROUTES.WEEK_DATE,
        params: {
          dateString: weekViewDateString(
            calendarDateInEffectiveTimeZone(monthDate),
          ),
        },
        search: (prev) => ({ ...prev, monthSelectedDay: monthDate }),
      });
    }
    if (view !== "month") return navigate({ to });

    const today = nowInEffectiveTimeZone().format(DATE_FORMAT);
    const dateString = (() => {
      if (pathname.startsWith(`${ROOT_ROUTES.DAY}/`)) {
        return pathname.slice(ROOT_ROUTES.DAY.length + 1);
      }
      if (
        pathname !== ROOT_ROUTES.WEEK &&
        !pathname.startsWith(`${ROOT_ROUTES.WEEK}/`)
      )
        return today;
      const { start, end } = useViewStore.getState().dates;
      const first = inEffectiveTimeZone(start).format(DATE_FORMAT);
      const last = inEffectiveTimeZone(end).format(DATE_FORMAT);
      const withinView = (date: unknown): date is string =>
        typeof date === "string" && first <= date && date <= last;
      const { pointerDraftDateKey, activeDayKeys } =
        useEventJumpStore.getState();
      if (withinView(pointerDraftDateKey)) return pointerDraftDateKey;
      const handedOffDate =
        "monthSelectedDay" in search ? search.monthSelectedDay : undefined;
      if (withinView(activeDayKeys[0]) && activeDayKeys[0] !== handedOffDate)
        return activeDayKeys[0];
      if (typeof handedOffDate === "string") return handedOffDate;
      const focused = getFocusedCalendarEvent();
      const event = focused
        ? findEventInCache(queryClient, focused.eventId, source)
        : null;
      if (event) {
        const date =
          event.schedule.kind === "allDay"
            ? event.schedule.start
            : inEffectiveTimeZone(event.schedule.start).format(DATE_FORMAT);
        if (withinView(date)) return date;
      }
      if (withinView(today)) return today;
      return first;
    })();
    return navigate({
      to: ROOT_ROUTES.MONTH_DATE,
      params: { dateString },
      search: (prev) => {
        const { monthSelectedDay: _selection, ...rest } =
          prev as typeof prev & { monthSelectedDay?: string };
        return rest;
      },
    });
  };
}
