import dayjs from "@core/util/date/dayjs";
import { type GridEvent } from "@web/common/types/web.event.types";
import { nudgeEventDates } from "@web/common/utils/event/event-nudge.util";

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

export const monthDragMovedEvent = (
  event: GridEvent,
  days: number,
): GridEvent | null => {
  if (days === 0) return null;
  const dates = nudgeEventDates(event, { days, minutes: 0 });
  if (!dates) return null;
  return { ...event, ...dates };
};
