import { Frequency } from "rrule";
import dayjs from "@core/util/date/dayjs";
import {
  buildRecurrencePresets,
  matchRecurrencePreset,
} from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/recurrence.presets";
import { describe, expect, it } from "bun:test";

describe("buildRecurrencePresets", () => {
  it("names each preset from the event's date", () => {
    const presets = buildRecurrencePresets(dayjs("2027-01-20T09:00:00"));

    expect(presets.map((preset) => preset.label)).toEqual([
      "Daily",
      "Weekly on Wednesday",
      "Monthly on the third Wednesday",
      "Annually on January 20",
      "Every weekday (Monday to Friday)",
    ]);
  });

  it("calls a fifth weekday the last one", () => {
    const presets = buildRecurrencePresets(dayjs("2027-01-29T09:00:00"));
    const monthly = presets.find((preset) => preset.id === "monthly");

    expect(monthly?.label).toBe("Monthly on the last Friday");
    expect(monthly?.pattern.nthWeekdays).toEqual([[4, -1]]);
  });
});

describe("matchRecurrencePreset", () => {
  const presets = buildRecurrencePresets(dayjs("2027-01-20T09:00:00"));

  it("finds the preset for weekdays in any order", () => {
    const match = matchRecurrencePreset(
      {
        freq: Frequency.WEEKLY,
        interval: 1,
        weekDays: ["friday", "monday", "wednesday", "tuesday", "thursday"],
        nthWeekdays: [],
      },
      presets,
    );

    expect(match?.id).toBe("weekdays");
  });

  it("returns null for a pattern only Custom describes", () => {
    const match = matchRecurrencePreset(
      {
        freq: Frequency.WEEKLY,
        interval: 2,
        weekDays: ["wednesday"],
        nthWeekdays: [],
      },
      presets,
    );

    expect(match).toBeNull();
  });
});
