import { type Event } from "@core/types/event.contracts";
import dayjs from "@core/util/date/dayjs";

export type MonthAllDayRange = { fixed: string; moving: string };
const DATE_FORMAT = dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT;

export const shiftMonthRangeDate = (date: string, days: number) =>
  dayjs.utc(date).add(days, "day").format(DATE_FORMAT);

export function monthAllDayBounds({ fixed, moving }: MonthAllDayRange) {
  const [start, last] = fixed <= moving ? [fixed, moving] : [moving, fixed];
  return { start, last, exclusiveEnd: shiftMonthRangeDate(last, 1) };
}

/** Which end the arrow keys move, or null while the range is one day. */
export function monthRangeEdge(
  range: MonthAllDayRange,
): "start" | "end" | null {
  if (range.moving === range.fixed) return null;
  return range.moving < range.fixed ? "start" : "end";
}

/** Tab switches the edge the arrows move, like edge focus in Week. */
export function toggleMonthRangeEdge(
  range: MonthAllDayRange,
): MonthAllDayRange {
  return { fixed: range.moving, moving: range.fixed };
}

export function chooseMonthRangeEdge(
  range: MonthAllDayRange,
  edge: "start" | "end",
): MonthAllDayRange {
  const { start, last } = monthAllDayBounds(range);
  return edge === "start"
    ? { fixed: last, moving: start }
    : { fixed: start, moving: last };
}

// The range handles were anchored to these exact dates and calendar. A
// concurrent details change can be preserved by opening a fresh draft, but
// never overwrite a schedule the user did not see or a moved occurrence.
export function monthRangeEditStillMatches(original: Event, latest: Event) {
  return (
    original.id === latest.id &&
    original.calendarId === latest.calendarId &&
    original.schedule.kind === "allDay" &&
    latest.schedule.kind === "allDay" &&
    original.schedule.start === latest.schedule.start &&
    original.schedule.end === latest.schedule.end
  );
}
