import dayjs from "@core/util/date/dayjs";
import { type GridEvent } from "@web/common/types/web.event.types";
import { shiftPointerDate } from "@web/grid/interaction/pointer-schedule";
import { inEffectiveTimeZone } from "@web/timezone/in-time-zone";

/** Matches week card-drag teaching (`attachPointerIntentTracker`). */
export const MONTH_EVENT_DRAG_THRESHOLD_PX = 8;

export const MONTH_GRID_DATE_ATTRIBUTE = "data-month-grid-date";

export const monthGridDateFromElement = (
  element: Element | null,
): string | null => {
  const cell = element?.closest(`[${MONTH_GRID_DATE_ATTRIBUTE}]`);
  if (!(cell instanceof HTMLElement)) return null;
  const date = cell.getAttribute(MONTH_GRID_DATE_ATTRIBUTE);
  return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
};

export const monthDragDayDelta = (
  originDate: string,
  targetDate: string,
): number => dayjs.utc(targetDate).diff(dayjs.utc(originDate), "day");

/** Moves whole days and keeps the clock times, also for an overnight event. */
export const monthDragMovedEvent = (
  event: GridEvent,
  days: number,
): GridEvent | null => {
  if (days === 0 || !event.startDate || !event.endDate) return null;
  const shift = (date: string) =>
    event.isAllDay
      ? shiftPointerDate(date.slice(0, 10), days)
      : inEffectiveTimeZone(date).add(days, "day").format();
  return {
    ...event,
    startDate: shift(event.startDate),
    endDate: shift(event.endDate),
  };
};

export type MonthDayRange = { first: string; last: string };

/** The days an event draws on, both ends included. */
export const monthEventDays = (event: GridEvent): MonthDayRange | null => {
  if (!event.startDate || !event.endDate) return null;
  if (event.isAllDay) {
    const first = event.startDate.slice(0, 10);
    const last = shiftPointerDate(event.endDate.slice(0, 10), -1);
    return { first, last: last < first ? first : last };
  }
  const start = inEffectiveTimeZone(event.startDate);
  // An event that ends at midnight does not reach into the next day.
  const end = inEffectiveTimeZone(event.endDate).subtract(1, "millisecond");
  const first = start.format(dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT);
  const last = end.format(dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT);
  return { first, last: last < first ? first : last };
};
