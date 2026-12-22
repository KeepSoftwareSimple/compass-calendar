import {
  resetEffectiveTimeZoneStoreForTests,
  setBrowserTimeZoneForTests,
  setCalendarTimeZoneHint,
  setPinnedTimeZone,
} from "@web/timezone/effective-timezone.store";
import { eventFormScheduleTimeZoneHintText } from "@web/views/Forms/EventForm/DateControlsSection/DateTimeSection/event-form-schedule-timezone-hint.util";
import { afterEach, describe, expect, it } from "bun:test";

afterEach(() => {
  resetEffectiveTimeZoneStoreForTests();
});

describe("eventFormScheduleTimeZoneHintText", () => {
  it("shows Berlin wall time with a GMT offset when the calendar is pinned to Denver", () => {
    setBrowserTimeZoneForTests("Etc/UTC");
    setCalendarTimeZoneHint("America/Denver");
    setPinnedTimeZone("America/Denver");

    const start = new Date("2026-10-31T18:00:00.000Z");
    const end = new Date("2026-10-31T19:30:00.000Z");
    expect(eventFormScheduleTimeZoneHintText("Europe/Berlin", start, end)).toBe(
      "7 - 8:30 PM GMT+1",
    );
  });

  it("labels a Denver event with MST or MDT for its date, not the city", () => {
    setBrowserTimeZoneForTests("Etc/UTC");
    setCalendarTimeZoneHint("America/Chicago");
    setPinnedTimeZone("America/Chicago");

    const winterStart = new Date("2027-01-06T22:30:00.000Z");
    const winterEnd = new Date("2027-01-07T02:30:00.000Z");
    expect(
      eventFormScheduleTimeZoneHintText(
        "America/Denver",
        winterStart,
        winterEnd,
      ),
    ).toBe("3:30 - 7:30 PM MST");

    const summerStart = new Date("2026-07-06T21:30:00.000Z");
    const summerEnd = new Date("2026-07-07T01:30:00.000Z");
    expect(
      eventFormScheduleTimeZoneHintText(
        "America/Denver",
        summerStart,
        summerEnd,
      ),
    ).toBe("3:30 - 7:30 PM MDT");
  });
});
