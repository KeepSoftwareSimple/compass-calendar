import { parseLifeDate } from "@core/life/life-math";

const weekDates = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function formatLifeWeekRange(date: string) {
  const start = parseLifeDate(date);
  if (!start) return date;
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return weekDates.formatRange(start, end);
}
