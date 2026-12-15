import { type GridEvent } from "@web/common/types/web.event.types";
import {
  layoutMonthWeeks,
  type MonthGridOccurrence,
  timelinePosition,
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
  hidden: false,
  continuesBefore: false,
  continuesAfter: false,
});

describe("Month view layout", () => {
  it("clips overnight events to the local midnight scale", () => {
    expect(timelinePosition(1380, 1510)).toEqual(timelinePosition(1380, 1440));
    expect(timelinePosition(-60, 360)).toEqual({ left: "0%", width: "25%" });
    expect(timelinePosition(720, 720)).toEqual({ left: "50%", width: "0%" });
  });

  it("distinguishes a packed morning from three calls spread across a day", () => {
    const crowdedMorning = [9, 10, 11].map((hour) =>
      timelinePosition(hour * 60, (hour + 1) * 60),
    );
    const spreadOut = [9, 13, 17].map((hour) =>
      timelinePosition(hour * 60, (hour + 1) * 60),
    );
    expect(crowdedMorning.map((item) => parseFloat(item.left))).toEqual([
      37.5, 41.66666666666667, 45.83333333333333,
    ]);
    expect(spreadOut.map((item) => parseFloat(item.left))).toEqual([
      37.5, 54.166666666666664, 70.83333333333334,
    ]);
  });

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
    expect(compact.timeline.map(({ id }) => id)).toEqual([
      "first",
      "second",
      "fourth",
    ]);
    expect(visibleMonthDay(day, 4).overflow).toBe(0);
    expect(visibleMonthDay(undefined, 1).overflow).toBe(0);
  });
});
