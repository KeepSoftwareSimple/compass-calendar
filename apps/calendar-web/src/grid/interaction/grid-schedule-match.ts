import dayjs from "@core/util/date/dayjs";

type GridSchedule = {
  startDate?: string;
  endDate?: string;
  isAllDay?: boolean;
  calendarId?: string | null;
};

// The same moment written two ways ("10:00-06:00" from an optimistic edit,
// "09:00-07:00" from the server in the event's own zone) is the same time.
const sameInstant = (a?: string, b?: string) =>
  a === b || (!!a && !!b && dayjs(a).valueOf() === dayjs(b).valueOf());

/**
 * Whether two grid events sit at the same place on the calendar. Compares
 * instants, not date strings, so a refetch that only rewrites an event's
 * dates in another time zone doesn't read as a move.
 */
export function sameGridSchedule(a: GridSchedule, b: GridSchedule): boolean {
  return (
    Boolean(a.isAllDay) === Boolean(b.isAllDay) &&
    (a.calendarId ?? null) === (b.calendarId ?? null) &&
    sameInstant(a.startDate, b.startDate) &&
    sameInstant(a.endDate, b.endDate)
  );
}
