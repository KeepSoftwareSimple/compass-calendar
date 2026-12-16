import { type GridEvent } from "@web/common/types/web.event.types";
import {
  layoutMonthWeeks,
  type MonthGridOccurrence,
  visibleMonthDay,
} from "@web/views/Month/month-grid-layout";
import { describe, expect, it } from "bun:test";

const occurrence = (
  id: string,
  startMinute: number,
  endMinute: number,
  isAllDay = false,
): MonthGridOccurrence => ({
  id,
  startMinute,
  endMinute,
  event: { isAllDay } as GridEvent,
  continuesBefore: false,
  continuesAfter: false,
});

describe("Month view layout", () => {
  it("packs spanning bars in stable lanes across the weekly row break", () => {
    const weeks = [
      ["a", "b", "c"],
      ["d", "e", "f"],
    ];
    const hold = occurrence("hold", 0, 1440, true);
    const trip = occurrence("trip", 0, 1440, true);
    const newcomer = occurrence("new", 0, 1440, true);
    const packed = layoutMonthWeeks(
      weeks,
      new Map([
        ["a", [hold]],
        ["b", [trip, hold]],
        ["c", [trip]],
        ["d", [newcomer, trip]],
        ["e", [trip]],
      ]),
    );
    const lanes = (week: number, day: string) =>
      packed[week]?.get(day)?.allDay.map(({ item, lane }) => [item.id, lane]);
    expect(lanes(0, "b")).toEqual([
      ["hold", 0],
      ["trip", 1],
    ]);
    expect(lanes(0, "c")).toEqual([["trip", 1]]);
    expect(lanes(1, "d")).toEqual([
      ["new", 0],
      ["trip", 1],
    ]);
    expect(lanes(1, "e")).toEqual([["trip", 1]]);
    expect(lanes(1, "f")).toEqual([]);
  });

  it("orders overlapping timed events deterministically and counts each occurrence once", () => {
    const timed = [
      occurrence("fourth", 660, 720),
      occurrence("second", 540, 600),
      occurrence("first", 540, 610),
    ];
    const trip = occurrence("trip", 0, 1440, true);
    const day = layoutMonthWeeks(
      [["a"]],
      new Map([["a", [trip, ...timed, trip]]]),
    )[0]?.get("a");
    const compact = visibleMonthDay(day, 3);
    expect(compact.count).toBe(4);
    expect(compact.overflow).toBe(2);
    expect(compact.timed.map(({ id }) => id)).toEqual(["first"]);
    expect(visibleMonthDay(day, 4).overflow).toBe(0);
    expect(visibleMonthDay(undefined, 1).overflow).toBe(0);
  });
});
