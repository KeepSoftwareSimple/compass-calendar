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

  it("keeps an unsaved draft in view: top all-day lane, last visible timed row", () => {
    const hold = occurrence("hold", 0, 1440, true);
    const draftAllDay = occurrence("draft", 0, 1440, true);
    const allDay = layoutMonthWeeks(
      [["a", "b"]],
      new Map([
        ["a", [hold]],
        ["b", [hold, draftAllDay]],
      ]),
      "draft",
    )[0];
    expect(
      allDay?.get("b")?.allDay.map(({ item, lane }) => [item.id, lane]),
    ).toEqual([
      ["draft", 0],
      ["hold", 1],
    ]);

    const timed = [
      occurrence("early", 300, 360),
      occurrence("mid", 400, 460),
      occurrence("late", 500, 560),
      occurrence("draft", 900, 960),
    ];
    const day = layoutMonthWeeks([["a"]], new Map([["a", timed]]))[0]?.get("a");
    expect(visibleMonthDay(day, 3).timed.map(({ id }) => id)).toEqual([
      "early",
      "mid",
    ]);
    expect(visibleMonthDay(day, 3, "draft").timed.map(({ id }) => id)).toEqual([
      "early",
      "draft",
    ]);
  });
});
