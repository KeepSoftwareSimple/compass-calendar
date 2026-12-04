import dayjs, { type Dayjs } from "@core/util/date/dayjs";
import { type GridEvent } from "@web/common/types/web.event.types";
import { toUTCOffset } from "@web/common/utils/datetime/web.date.util";
import { useViewStore } from "@web/events/stores/view.store";
import {
  DAY_COLUMN_MIN_USABLE_WIDTH,
  GRID_MARGIN_LEFT,
} from "@web/grid/grid.constants";
import {
  calendarDateInEffectiveTimeZone,
  inEffectiveTimeZone,
} from "@web/timezone/in-time-zone";

export const WEEK_DAY_COUNT = 7;

/**
 * Week-events fetch window from an anchor (the first visible day). Always
 * {@link WEEK_DAY_COUNT} local days: exclusive next midnight so all-day
 * membership via date-slice exclusive end includes the last fetched day.
 * Shared by `useWeek` and the week route-loader prefetch so they hit one key.
 */
export function weekEventsQueryWindow(anchor: Dayjs) {
  const startOfView = anchor.startOf("day");
  const endOfView = startOfView.add(WEEK_DAY_COUNT, "day").startOf("day");
  return { startOfView, endOfView };
}

/** Query range strings for {@link weekEventsQueryWindow}, matching dayEventQueryRange. */
export function weekEventQueryRange(anchor: Dayjs) {
  const { startOfView, endOfView } = weekEventsQueryWindow(anchor);
  return {
    startDate: toUTCOffset(startOfView),
    endDate: toUTCOffset(endOfView),
  };
}

/**
 * How many day columns fit in the week grid track without squishing events
 * below a readable width. The hour labels margin is part of the track, so it
 * is subtracted before dividing.
 */
export const computeVisibleDayCount = (
  trackWidth: number,
  marginLeft: number = GRID_MARGIN_LEFT,
) =>
  Math.min(
    Math.max(
      Math.floor((trackWidth - marginLeft) / DAY_COLUMN_MIN_USABLE_WIDTH),
      1,
    ),
    WEEK_DAY_COUNT,
  );

/**
 * Index of the first visible day within the week. Narrow windows page through
 * the calendar week from Sunday in visible-day-count steps, with the last page
 * ending on Saturday, so a window starts on Sunday whenever that keeps the
 * anchor day visible. A full-width window is always offset 0.
 */
export const computeVisibleWindowOffset = ({
  anchorIndex,
  visibleDayCount,
}: {
  anchorIndex: number;
  visibleDayCount: number;
}) =>
  Math.min(
    Math.floor(anchorIndex / visibleDayCount) * visibleDayCount,
    WEEK_DAY_COUNT - visibleDayCount,
  );

/** Sunday 00:00 for the calendar week containing `day` (matches Day.js `startOf("week")`). */
export const sundayWeekViewStart = (day: Dayjs) => day.startOf("week");

/**
 * First visible day after paging one window forward or back. Week-aligned
 * windows step through the pages of {@link computeVisibleWindowOffset} and
 * cross into the next or previous week at its Sunday or last page, so paging
 * never drifts off the week start. A window the user shifted by hand
 * (Shift+J/K) keeps its alignment and moves by the visible day count.
 */
export const pagedWindowStart = (
  start: Dayjs,
  direction: 1 | -1,
  visibleDayCount: number,
): Dayjs => {
  const weekStart = sundayWeekViewStart(start);
  const offset = start.diff(weekStart, "day");
  const lastPage = WEEK_DAY_COUNT - visibleDayCount;
  if (offset % visibleDayCount !== 0 && offset !== lastPage) {
    return start.add(direction * visibleDayCount, "day");
  }
  if (direction === 1) {
    return offset === lastPage
      ? weekStart.add(WEEK_DAY_COUNT, "day")
      : weekStart.add(Math.min(offset + visibleDayCount, lastPage), "day");
  }
  if (offset === 0) {
    return weekStart.subtract(visibleDayCount, "day");
  }
  return weekStart.add(
    computeVisibleWindowOffset({ anchorIndex: offset - 1, visibleDayCount }),
    "day",
  );
};

/**
 * First visible day for a partial-week window that still includes `day`.
 * Anchors partial-week scrolling so the anchor day stays visible.
 */
export const currentWeekWindowStart = (
  day: Dayjs,
  visibleDayCount: number,
): Dayjs => {
  const weekStart = sundayWeekViewStart(day.startOf("day"));
  const anchorIndex = day.startOf("day").diff(weekStart, "day");
  const offset = computeVisibleWindowOffset({ anchorIndex, visibleDayCount });
  return weekStart.add(offset, "day");
};

/**
 * Week URL date for jumping to `day` from outside the week view (go-to-date,
 * search, life view, booking). Keeps day labels on the calendar week
 * instead of starting the window on `day`, and keeps `day` visible when the
 * last week view showed fewer than seven columns.
 */
export const weekViewDateString = (day: Dayjs): string => {
  const { start, end } = useViewStore.getState().dates;
  const visibleDayCount = Math.min(
    Math.max(dayjs(end).diff(dayjs(start), "day") + 1, 1),
    WEEK_DAY_COUNT,
  );
  return currentWeekWindowStart(day, visibleDayCount).format(
    dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT,
  );
};

type EventDates = Pick<GridEvent, "startDate" | "endDate">;

/**
 * Timed events render in the column of their start date (mirrors
 * getTimedEventPosition), so visibility is start-date membership.
 */
export const isTimedEventInVisibleDays = (
  event: EventDates,
  visibleDays: Dayjs[],
) => {
  const start = inEffectiveTimeZone(event.startDate);
  return visibleDays.some((day) => day.isSame(start, "day"));
};

/**
 * All-day events store an exclusive end date; an event is visible when its
 * inclusive span overlaps the window (mirrors getAllDayEventPosition,
 * which clamps the span to the visible dates).
 */
export const isAllDayEventInVisibleDays = (
  event: EventDates,
  visibleDays: Dayjs[],
) => {
  const visibleStart = visibleDays[0]?.startOf("day");
  const visibleEnd = visibleDays[visibleDays.length - 1]?.startOf("day");
  if (!visibleStart || !visibleEnd) {
    return false;
  }

  const eventStart = calendarDateInEffectiveTimeZone(event.startDate).startOf(
    "day",
  );
  const exclusiveEnd = calendarDateInEffectiveTimeZone(event.endDate).startOf(
    "day",
  );
  const eventEnd = exclusiveEnd.isAfter(eventStart)
    ? exclusiveEnd.subtract(1, "day")
    : eventStart;

  return !eventEnd.isBefore(visibleStart) && !eventStart.isAfter(visibleEnd);
};
