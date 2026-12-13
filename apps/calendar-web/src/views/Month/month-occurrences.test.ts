import { Origin } from "@core/constants/core.constants";
import { type GridEvent } from "@web/common/types/web.event.types";
import { gridEventDefaultPosition } from "@web/common/utils/event/event.util";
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
