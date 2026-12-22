import { BOOKING_MAX_MEETING_TYPES } from "@core/types/booking.contracts";
import { type CalendlyImportResult } from "@core/types/calendly-import.contracts";
import { TimeZoneSchema } from "@core/types/domain-primitives";
import { calendlyImportPatch } from "@web/booking/calendly-import.util";
import { describe, expect, it } from "bun:test";

const empty: CalendlyImportResult = {
  meetingTypes: [],
  skippedEventTypes: [],
  weeklyAvailability: [],
  timeZone: null,
  meetingBufferMinutes: 0,
  meetingLocation: null,
  guestQuestion: null,
};

const full: CalendlyImportResult = {
  meetingTypes: [
    { label: "Intro call", durationMinutes: 15, calendlyDurationMinutes: 15 },
    { label: "Deep dive", durationMinutes: 45, calendlyDurationMinutes: 50 },
  ],
  skippedEventTypes: ["Team demo"],
  weeklyAvailability: [{ weekday: 1, start: "09:00", end: "17:00" }],
  timeZone: TimeZoneSchema.parse("America/Denver"),
  meetingBufferMinutes: 15,
  meetingLocation: "12 Main St",
  guestQuestion: "What would you like to cover?",
};

describe("calendlyImportPatch", () => {
  it("fills the form and keeps the first type's id so links still work", () => {
    const { patch, summary } = calendlyImportPatch(
      { durationMinutes: 30 },
      full,
      () => "type-new",
    );

    expect(patch).toEqual({
      durationMinutes: 15,
      meetingTypes: [
        { id: "default", label: "Intro call", durationMinutes: 15 },
        { id: "type-new", label: "Deep dive", durationMinutes: 45 },
      ],
      weeklyAvailability: full.weeklyAvailability,
      timeZone: TimeZoneSchema.parse("America/Denver"),
      meetingBufferMinutes: 15,
      meetingLocation: "12 Main St",
      guestQuestion: "What would you like to cover?",
    });
    expect(summary).toEqual([
      "Imported 2 meeting types, weekly hours, time zone, a 15 minute buffer, location and guest question from Calendly. Check them below, then save.",
      "Lengths changed to the closest Compass offers: Deep dive (50 min is now 45 min).",
      `Not imported: Team demo. Compass Meetings offers up to ${BOOKING_MAX_MEETING_TYPES} one-on-one meeting types.`,
    ]);
  });

  it("makes distinct ids for new types", () => {
    const ids = ["type-1", "type-2"];
    const { patch } = calendlyImportPatch(
      { durationMinutes: 30 },
      {
        ...empty,
        meetingTypes: [
          { label: "A", durationMinutes: 15, calendlyDurationMinutes: 15 },
          { label: "B", durationMinutes: 30, calendlyDurationMinutes: 30 },
          { label: "C", durationMinutes: 60, calendlyDurationMinutes: 60 },
        ],
      },
      () => ids.shift() ?? "type-x",
    );
    expect(patch.meetingTypes?.map((type) => type.id)).toEqual([
      "default",
      "type-1",
      "type-2",
    ]);
  });

  it("leaves the form alone when Calendly had nothing to bring", () => {
    const { patch, summary } = calendlyImportPatch(
      { durationMinutes: 30 },
      empty,
    );
    expect(patch).toEqual({});
    expect(summary).toEqual([
      "Calendly had no active one-on-one meeting types or weekly hours to bring over.",
    ]);
  });
});
