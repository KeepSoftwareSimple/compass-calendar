import {
  BOOKING_MAX_TIME_OFF_RANGES,
  type BookingTimeOff,
  type BookingTimeOffRange,
} from "@core/types/booking.contracts";
import dayjs from "@core/util/date/dayjs";

/** Today's date in the page's time zone, as YYYY-MM-DD. */
export const todayInTimeZone = (timeZone: string, now = new Date()): string =>
  dayjs(now).tz(timeZone).format("YYYY-MM-DD");

/** Ranges that ended before today no longer block anything. */
const withoutEnded = (value: BookingTimeOff, today: string): BookingTimeOff =>
  value.filter((range) => range.end >= today);

export const canAddTimeOff = (value: BookingTimeOff, today: string): boolean =>
  withoutEnded(value, today).length < BOOKING_MAX_TIME_OFF_RANGES;

/** Adds a one-day range for today, dropping ranges that already ended. */
export const addTimeOff = (
  value: BookingTimeOff,
  today: string,
): BookingTimeOff => [
  ...withoutEnded(value, today),
  { start: today, end: today },
];

export const removeTimeOff = (
  value: BookingTimeOff,
  index: number,
  today: string,
): BookingTimeOff =>
  withoutEnded(
    value.filter((_, at) => at !== index),
    today,
  );

/**
 * Changes one side of a range. Moving the start past the end, or the end
 * before the start, moves the other side with it so a range stays valid.
 * An empty date (a cleared input) leaves the range as it was.
 */
export const updateTimeOff = (
  value: BookingTimeOff,
  index: number,
  side: keyof BookingTimeOffRange,
  date: string,
  today: string,
): BookingTimeOff => {
  if (date === "") return value;
  const next = value.map((range, at) => {
    if (at !== index) return range;
    if (side === "start") {
      return { start: date, end: range.end < date ? date : range.end };
    }
    return { start: range.start > date ? date : range.start, end: date };
  });
  return withoutEnded(next, today);
};
