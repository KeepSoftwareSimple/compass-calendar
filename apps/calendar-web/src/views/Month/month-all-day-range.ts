import dayjs from "@core/util/date/dayjs";

export type MonthAllDayRange = { fixed: string; moving: string };
const DATE_FORMAT = dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT;

export const shiftMonthRangeDate = (date: string, days: number) =>
  dayjs.utc(date).add(days, "day").format(DATE_FORMAT);

export function monthAllDayBounds({ fixed, moving }: MonthAllDayRange) {
  const [start, last] = fixed <= moving ? [fixed, moving] : [moving, fixed];
  return { start, last, exclusiveEnd: shiftMonthRangeDate(last, 1) };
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
