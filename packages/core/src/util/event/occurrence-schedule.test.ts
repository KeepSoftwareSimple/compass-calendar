import {
  DateOnlySchema,
  DateTimeSchema,
  TimeZoneSchema,
} from "@core/types/domain-primitives";
import { type EventSchedule } from "@core/types/event.contracts";
import { occurrenceScheduleAt } from "@core/util/event/occurrence-schedule";
import { describe, expect, it } from "bun:test";

const timed = (start: string, end: string, zone = "UTC"): EventSchedule => ({
  kind: "timed",
  start: DateTimeSchema.parse(start),
  end: DateTimeSchema.parse(end),
  timeZone: TimeZoneSchema.parse(zone),
});

const allDay = (start: string, end: string): EventSchedule => ({
  kind: "allDay",
  start: DateOnlySchema.parse(start),
  end: DateOnlySchema.parse(end),
});

describe("occurrenceScheduleAt", () => {
  it("moves a timed base to the occurrence instant, keeping its length", () => {
    const base = timed("2026-05-04T09:00:00.000Z", "2026-05-04T10:30:00.000Z");

    expect(occurrenceScheduleAt(base, "2026-05-18T09:00:00.000Z")).toEqual(
      timed("2026-05-18T09:00:00Z", "2026-05-18T10:30:00Z"),
    );
  });

  it("keeps the base zone rather than the occurrence's offset", () => {
    const base = timed(
      "2026-05-04T09:00:00-04:00",
      "2026-05-04T10:00:00-04:00",
      "America/New_York",
    );

    expect(occurrenceScheduleAt(base, "2026-05-18T13:00:00.000Z")).toEqual(
      timed(
        "2026-05-18T09:00:00-04:00",
        "2026-05-18T10:00:00-04:00",
        "America/New_York",
      ),
    );
  });

  it("accepts a Date as the occurrence start", () => {
    const base = timed("2026-05-04T09:00:00.000Z", "2026-05-04T10:00:00.000Z");

    expect(
      occurrenceScheduleAt(base, new Date("2026-05-18T09:00:00.000Z")),
    ).toEqual(timed("2026-05-18T09:00:00Z", "2026-05-18T10:00:00Z"));
  });

  it("moves a single-day all-day base to the occurrence's date", () => {
    expect(
      occurrenceScheduleAt(
        allDay("2026-05-04", "2026-05-05"),
        "2026-05-18T00:00:00.000Z",
      ),
    ).toEqual(allDay("2026-05-18", "2026-05-19"));
  });

  it("keeps a multi-day all-day length", () => {
    expect(
      occurrenceScheduleAt(
        allDay("2027-01-04", "2027-01-11"),
        "2027-11-03T00:00:00.000Z",
      ),
    ).toEqual(allDay("2027-11-03", "2027-11-10"));
  });

  it("counts an all-day length the same in every host zone", () => {
    // The rule is calendar arithmetic, so the host's zone must not reach it.
    // This span crosses US fall-back: comparing the two dates as instants in
    // a DST zone yields 6 days and shortens the series to 2027-11-09. The
    // suite runs under UTC, where that mistake is invisible, so the zones are
    // exercised explicitly here.
    const base = allDay("2027-11-03", "2027-11-10");
    const original = process.env.TZ;

    try {
      const lengths = ["UTC", "America/New_York", "Australia/Sydney"].map(
        (zone) => {
          process.env.TZ = zone;
          const moved = occurrenceScheduleAt(base, "2027-11-03T00:00:00.000Z");
          if (moved.kind !== "allDay") throw new Error("expected allDay");
          return `${moved.start}..${moved.end}`;
        },
      );

      expect(new Set(lengths).size).toBe(1);
      expect(lengths[0]).toBe("2027-11-03..2027-11-10");
    } finally {
      // Assigning undefined would set the literal string "undefined" and
      // leave every later test in this process on an invalid zone.
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});
