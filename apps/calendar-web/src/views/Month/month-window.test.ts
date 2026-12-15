import {
  monthQueryRange,
  monthWindow,
  pageMonthDate,
  selectMonthDate,
  stepMonthDate,
} from "@web/views/Month/month-window";
import { describe, expect, test } from "bun:test";

describe("Month date window", () => {
  test.each([
    ["2026-02-08", 4, "2026-02-01", "2026-03-01"],
    ["2027-01-31", 6, "2026-12-27", "2027-02-07"],
    ["2028-02-29", 5, "2028-01-30", "2028-03-05"],
  ] as const)(
    "covers %s with %i Sunday-aligned rows",
    (date, size, start, end) => {
      const window = monthWindow(date);
      expect(window.startKey).toBe(start);
      expect(window.exclusiveEndKey).toBe(end);
      expect(window.weeks).toHaveLength(size);
      expect(window.weeks.every((week) => week.length === 7)).toBe(true);
      expect(new Set(window.weeks.flat()).size).toBe(size * 7);
      expect(window.weeks.flat()).toContain(date);
    },
  );

  test("keeps the day preference while paging and resets it on explicit moves", () => {
    const january = selectMonthDate("2027-01-31");
    const february = pageMonthDate(january, 1);
    expect(february.dateKey).toBe("2027-02-28");
    expect(pageMonthDate(february, 1).dateKey).toBe("2027-03-31");
    expect(pageMonthDate(february, -1)).toEqual(january);
    expect(pageMonthDate(selectMonthDate("2028-01-31"), 1).dateKey).toBe(
      "2028-02-29",
    );
    expect(pageMonthDate(stepMonthDate(february, -1), 1).dateKey).toBe(
      "2027-03-27",
    );
    expect(stepMonthDate(february, 1).dateKey).toBe("2027-03-01");
    expect(stepMonthDate(january, 7).dateKey).toBe("2027-02-07");
  });

  test.each([
    ["2027-03-01", "-05:00", "-04:00"],
    ["2027-11-01", "-04:00", "-05:00"],
  ] as const)(
    "uses both effective offsets across DST for %s",
    (date, first, last) => {
      const window = monthWindow(date);
      const range = monthQueryRange(window, "America/New_York");
      expect(range.startDate).toBe(`${window.startKey}T00:00:00${first}`);
      expect(range.endDate).toBe(`${window.exclusiveEndKey}T00:00:00${last}`);
    },
  );

  test("keeps the same calendar dates on opposite sides of UTC", () => {
    const window = monthWindow("2027-01-31");
    expect(monthQueryRange(window, "Pacific/Kiritimati").startDate).toBe(
      `${window.startKey}T00:00:00+14:00`,
    );
    expect(monthQueryRange(window, "Pacific/Honolulu").startDate).toBe(
      `${window.startKey}T00:00:00-10:00`,
    );
  });
});
