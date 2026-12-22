import {
  chooseMonthRangeEdge,
  monthAllDayBounds,
  monthRangeEdge,
  shiftMonthRangeDate,
  toggleMonthRangeEdge,
} from "@web/views/Month/month-all-day-range";
import { expect, test } from "bun:test";

test("keeps an inclusive one-day selection with an exclusive civil end", () => {
  expect(
    monthAllDayBounds({ fixed: "2028-02-29", moving: "2028-02-29" }),
  ).toEqual({
    start: "2028-02-29",
    last: "2028-02-29",
    exclusiveEnd: "2028-03-01",
  });
});

test("switches ends without changing the span and flips across the anchor", () => {
  const range = { fixed: "2027-03-14", moving: "2027-03-15" };
  const start = chooseMonthRangeEdge(range, "start");
  expect(monthAllDayBounds(start)).toEqual(monthAllDayBounds(range));
  expect(start.moving).toBe("2027-03-14");
  const flipped = { ...start, moving: shiftMonthRangeDate(start.moving, 2) };
  expect(monthAllDayBounds(flipped)).toEqual({
    start: "2027-03-15",
    last: "2027-03-16",
    exclusiveEnd: "2027-03-17",
  });
});

test("Tab swaps the moving edge and keeps the dates", () => {
  const range = { fixed: "2027-03-14", moving: "2027-03-16" };
  expect(monthRangeEdge(range)).toBe("end");
  const swapped = toggleMonthRangeEdge(range);
  expect(monthRangeEdge(swapped)).toBe("start");
  expect(monthAllDayBounds(swapped)).toEqual(monthAllDayBounds(range));
  expect(
    monthRangeEdge({ fixed: "2027-03-14", moving: "2027-03-14" }),
  ).toBeNull();
});
