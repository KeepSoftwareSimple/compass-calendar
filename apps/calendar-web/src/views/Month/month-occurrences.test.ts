import { Origin } from "@core/constants/core.constants";
import { type GridEvent } from "@web/common/types/web.event.types";
import { gridEventDefaultPosition } from "@web/common/utils/event/event.util";
import { timelinePosition } from "@web/views/Month/month-grid-layout";
import { monthOccurrences } from "@web/views/Month/month-occurrences";
import { describe, expect, test } from "bun:test";

function event(
  id: string,
  startDate: string,
  endDate: string,
  isAllDay = false,
): GridEvent {
  return {
    _id: id,
    title: id,
    origin: Origin.COMPASS,
    user: "",
    startDate,
    endDate,
    isAllDay,
    position: gridEventDefaultPosition,
  };
}

describe("Month event projection", () => {
  const dates = ["2027-03-13", "2027-03-14", "2027-03-15"];
  const zone = "America/New_York";

  test("clips overnight intervals and uses the local wall-clock scale across DST", () => {
    const events = [
      event(
        "midnight",
        "2027-03-12T23:00:00-05:00",
        "2027-03-13T00:00:00-05:00",
      ),
      event(
        "overnight",
        "2027-03-13T23:00:00-05:00",
        "2027-03-14T04:00:00-04:00",
      ),
      event(
        "sunrise",
        "2027-03-14T08:00:00-04:00",
        "2027-03-14T09:00:00-04:00",
      ),
    ];
    const projected = monthOccurrences(
      dates,
      events,
      zone,
      new Set(["overnight"]),
    );
    expect(projected.get(dates[0])).toMatchObject([
      {
        id: "overnight",
        continuesBefore: false,
        continuesAfter: true,
        hidden: true,
        startMinute: 1380,
        endMinute: 1440,
      },
    ]);
    expect(projected.get(dates[1])).toMatchObject([
      {
        id: "overnight",
        continuesBefore: true,
        continuesAfter: false,
        startMinute: 0,
        endMinute: 240,
      },
      {
        id: "sunrise",
        continuesBefore: false,
        continuesAfter: false,
        startMinute: 480,
        endMinute: 540,
      },
    ]);
    expect(projected.has(dates[2])).toBe(false);
  });

  test("keeps a visible rail marker when the two fall-back 01:30 instants are an hour apart", () => {
    const date = "2027-11-07";
    const start = `${date}T01:30:00-04:00`;
    const end = `${date}T01:30:00-05:00`;
    expect(Date.parse(end) - Date.parse(start)).toBe(3_600_000);

    const projected = monthOccurrences(
      [date],
      [event("repeated hour", start, end)],
      zone,
      new Set(),
    );
    const [item] = projected.get(date) ?? [];
    expect(item).toMatchObject({
      id: "repeated hour",
      startMinute: 90,
      endMinute: 91,
    });
    if (!item) throw new Error("Expected a fall-back rail marker");
    const { width } = timelinePosition(item.startMinute, item.endMinute);
    expect(Number.parseFloat(width)).toBeGreaterThan(0);
  });

  test("orders the two passes through fall-back by actual start time", () => {
    const date = "2027-11-07";
    const events = [
      event("second pass", `${date}T01:15:00-05:00`, `${date}T01:20:00-05:00`),
      event("first pass", `${date}T01:30:00-04:00`, `${date}T01:35:00-04:00`),
    ];
    const projected = monthOccurrences([date], events, zone, new Set());
    expect(projected.get(date)?.map(({ id }) => id)).toEqual([
      "first pass",
      "second pass",
    ]);
  });

  test("includes an interval that extends a fraction of a second past midnight", () => {
    const events = [
      event(
        "crossing",
        "2027-03-13T23:00:00-05:00",
        "2027-03-14T00:00:00.500-05:00",
      ),
    ];
    const projected = monthOccurrences(dates, events, zone, new Set());
    expect(projected.get(dates[0])).toMatchObject([{ continuesAfter: true }]);
    expect(projected.get(dates[1])).toMatchObject([
      { continuesBefore: true, startMinute: 0, endMinute: 1 },
    ]);
  });

  test("uses all-day civil keys and an exclusive end in any zone", () => {
    const events = [event("trip", "2027-03-12", "2027-03-15", true)];
    for (const timeZone of ["Pacific/Kiritimati", "Pacific/Honolulu"]) {
      const projected = monthOccurrences(dates, events, timeZone, new Set());
      expect(projected.get(dates[0])).toMatchObject([
        { id: "trip", continuesBefore: true, continuesAfter: true },
      ]);
      expect(projected.get(dates[1])).toMatchObject([
        { id: "trip", continuesBefore: true, continuesAfter: false },
      ]);
      expect(projected.has(dates[2])).toBe(false);
    }
  });
});
