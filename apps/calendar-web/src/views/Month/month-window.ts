import dayjs from "@core/util/date/dayjs";
import { calendarDateInEffectiveTimeZone } from "@web/timezone/in-time-zone";

const DAY_FORMAT = dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT;
const DAYS_IN_WEEK = 7;

// A UTC civil date is an arithmetic coordinate, never a source event instant.
const civilDate = (key: string) => dayjs.utc(key);
const toKey = (date: ReturnType<typeof civilDate>) => date.format(DAY_FORMAT);

export interface MonthCursor {
  dateKey: string;
  preferredDay: number;
}

export const selectMonthDate = (dateKey: string): MonthCursor => ({
  dateKey,
  preferredDay: civilDate(dateKey).date(),
});

export function stepMonthDate(
  cursor: MonthCursor,
  days: -7 | -1 | 1 | 7,
): MonthCursor {
  return selectMonthDate(toKey(civilDate(cursor.dateKey).add(days, "day")));
}

export function pageMonthDate(
  cursor: MonthCursor,
  direction: -1 | 1,
): MonthCursor {
  const target = civilDate(cursor.dateKey)
    .startOf("month")
    .add(direction, "month");
  return {
    dateKey: toKey(
      target.date(Math.min(cursor.preferredDay, target.daysInMonth())),
    ),
    preferredDay: cursor.preferredDay,
  };
}

export function monthWindow(selectedDate: string) {
  const monthStart = civilDate(selectedDate).startOf("month");
  const first = monthStart.startOf("week");
  const end = monthStart.endOf("month").startOf("week").add(1, "week");
  const weekCount = end.diff(first, "week");

  return {
    monthKey: monthStart.format("YYYY-MM"),
    label: monthStart.format("MMMM YYYY"),
    startKey: toKey(first),
    exclusiveEndKey: toKey(end),
    weeks: Array.from({ length: weekCount }, (_, week) =>
      Array.from({ length: DAYS_IN_WEEK }, (_, weekday) =>
        toKey(first.add(week * DAYS_IN_WEEK + weekday, "day")),
      ),
    ),
  };
}

export function monthQueryRange(
  {
    startKey,
    exclusiveEndKey,
  }: Pick<ReturnType<typeof monthWindow>, "startKey" | "exclusiveEndKey">,
  timeZone: string,
) {
  // Resolve each boundary separately, including its own local UTC offset.
  return {
    startDate: calendarDateInEffectiveTimeZone(startKey, timeZone).format(),
    endDate: calendarDateInEffectiveTimeZone(
      exclusiveEndKey,
      timeZone,
    ).format(),
  };
}
