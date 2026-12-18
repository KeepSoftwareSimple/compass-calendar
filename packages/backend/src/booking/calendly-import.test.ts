import { Logger } from "@core/logger/winston.logger";
import { BookingException } from "@backend/booking/booking.error";
import {
  bufferAtLeast,
  importFromCalendly,
  mapCalendlyImport,
  nearestDuration,
  weeklyHoursOf,
} from "@backend/booking/calendly-import";
import { describe, expect, it, spyOn } from "bun:test";

const eventType = (overrides: Record<string, unknown> = {}) => ({
  name: "Intro call",
  active: true,
  kind: "solo",
  type: "StandardEventType",
  pooling_type: null,
  deleted_at: null,
  position: 0,
  duration: 30,
  before_buffer: 0,
  after_buffer: 0,
  locations: [{ kind: "google_conference" }],
  custom_questions: [],
  ...overrides,
});

const workingHours = {
  default: true,
  name: "Working hours",
  timezone: "America/Denver",
  rules: [
    {
      type: "wday",
      wday: "monday",
      intervals: [
        { from: "09:00", to: "12:00" },
        { from: "11:00", to: "17:00" },
      ],
    },
    {
      type: "wday",
      wday: "tuesday",
      intervals: [{ from: "13:00", to: "24:00" }],
    },
    { type: "wday", wday: "saturday", intervals: [] },
    { type: "date", date: "2026-12-24", intervals: [] },
  ],
};

describe("nearestDuration", () => {
  it("keeps lengths Compass offers and rounds others to the closest", () => {
    expect(nearestDuration(30)).toBe(30);
    expect(nearestDuration(25)).toBe(30);
    expect(nearestDuration(50)).toBe(45);
    expect(nearestDuration(5)).toBe(15);
    expect(nearestDuration(240)).toBe(120);
  });
});

describe("bufferAtLeast", () => {
  it("rounds up to a buffer Compass offers, capped at 30", () => {
    expect(bufferAtLeast(0)).toBe(0);
    expect(bufferAtLeast(7)).toBe(10);
    expect(bufferAtLeast(45)).toBe(30);
  });
});

describe("weeklyHoursOf", () => {
  it("maps weekday rules, merges overlaps, and drops date overrides", () => {
    expect(weeklyHoursOf(workingHours)).toEqual([
      { weekday: 1, start: "09:00", end: "17:00" },
      { weekday: 2, start: "13:00", end: "23:59" },
    ]);
  });

  it("returns no hours when there is no schedule", () => {
    expect(weeklyHoursOf(undefined)).toEqual([]);
  });
});

describe("mapCalendlyImport", () => {
  it("brings over up to three one-on-one types in Calendly's order", () => {
    const result = mapCalendlyImport({
      userTimeZone: "America/Chicago",
      eventTypes: [
        eventType({ name: "Deep dive", position: 2, duration: 50 }),
        eventType({ name: "Intro call", position: 0, duration: 15 }),
        eventType({ name: "Team demo", position: 1, kind: "group" }),
        eventType({ name: "Check-in", position: 3, duration: 25 }),
        eventType({ name: "Strategy", position: 4, duration: 60 }),
        eventType({ name: "Old", position: 5, active: false }),
        { broken: true },
      ],
      schedules: [workingHours],
    });

    expect(result.meetingTypes).toEqual([
      { label: "Intro call", durationMinutes: 15, calendlyDurationMinutes: 15 },
      { label: "Deep dive", durationMinutes: 45, calendlyDurationMinutes: 50 },
      { label: "Check-in", durationMinutes: 30, calendlyDurationMinutes: 25 },
    ]);
    expect(result.skippedEventTypes).toEqual(["Team demo", "Strategy"]);
    expect(result.timeZone).toBe("America/Denver");
    expect(result.weeklyAvailability).toHaveLength(2);
  });

  it("takes the largest buffer, the first type's place and question", () => {
    const result = mapCalendlyImport({
      userTimeZone: "America/Chicago",
      eventTypes: [
        eventType({
          before_buffer: 5,
          after_buffer: 10,
          locations: [
            { kind: "physical", location: "  12 Main St, Bozeman  " },
          ],
          custom_questions: [
            { name: "Phone", type: "phone_number", position: 0, enabled: true },
            { name: "Hidden", type: "text", position: 1, enabled: false },
            {
              name: "What would you like to cover?",
              type: "text",
              position: 2,
              enabled: true,
            },
          ],
        }),
        eventType({ name: "Long", position: 1, after_buffer: 15 }),
      ],
      schedules: [],
    });

    expect(result.meetingBufferMinutes).toBe(15);
    expect(result.meetingLocation).toBe("12 Main St, Bozeman");
    expect(result.guestQuestion).toBe("What would you like to cover?");
    expect(result.timeZone).toBe("America/Chicago");
    expect(result.weeklyAvailability).toEqual([]);
  });

  it("uses a phone number guests call, and nothing for video", () => {
    const phone = mapCalendlyImport({
      userTimeZone: null,
      eventTypes: [
        eventType({
          locations: [
            { kind: "inbound_call", phone_number: "+1 406 555 0100" },
          ],
        }),
      ],
      schedules: [],
    });
    expect(phone.meetingLocation).toBe("+1 406 555 0100");
    expect(phone.timeZone).toBeNull();

    const video = mapCalendlyImport({
      userTimeZone: null,
      eventTypes: [eventType()],
      schedules: [],
    });
    expect(video.meetingLocation).toBeNull();
    expect(video.guestQuestion).toBeNull();
  });

  it("shortens long names to fit", () => {
    const result = mapCalendlyImport({
      userTimeZone: null,
      eventTypes: [eventType({ name: "A".repeat(60) })],
      schedules: [],
    });
    expect(result.meetingTypes[0]?.label).toHaveLength(40);
  });
});

describe("importFromCalendly", () => {
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });

  it("reads the token owner's types and default hours", async () => {
    const calls: Array<{ url: string; auth: string | null }> = [];
    const result = await importFromCalendly(
      "secret-token",
      async (url, init) => {
        calls.push({
          url,
          auth: new Headers(init.headers).get("Authorization"),
        });
        if (url.endsWith("/users/me")) {
          return respond({
            resource: {
              uri: "https://api.calendly.com/users/ABC",
              timezone: "America/Chicago",
            },
          });
        }
        if (url.includes("/event_types?")) {
          return respond({ collection: [eventType()] });
        }
        return respond({ collection: [workingHours] });
      },
    );

    expect(calls.map((call) => call.auth)).toEqual([
      "Bearer secret-token",
      "Bearer secret-token",
      "Bearer secret-token",
    ]);
    expect(calls[1]?.url).toContain(
      "user=https%3A%2F%2Fapi.calendly.com%2Fusers%2FABC",
    );
    expect(result.meetingTypes).toHaveLength(1);
    expect(result.weeklyAvailability).toHaveLength(2);
  });

  it("still imports types when hours can't be read", async () => {
    const result = await importFromCalendly("token", async (url) => {
      if (url.endsWith("/users/me")) {
        return respond({
          resource: { uri: "https://api.calendly.com/users/A" },
        });
      }
      if (url.includes("/event_types?")) {
        return respond({ collection: [eventType()] });
      }
      return respond({}, 403);
    });
    expect(result.meetingTypes).toHaveLength(1);
    expect(result.weeklyAvailability).toEqual([]);
  });

  it("says the token was rejected on 401", async () => {
    const error = await importFromCalendly("bad", async () =>
      respond({}, 401),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BookingException);
    expect((error as BookingException).bookingCode).toBe("INVALID_INPUT");
  });

  it("reports Calendly as unreachable on a network or server error", async () => {
    const network = await importFromCalendly("t", async () => {
      throw new Error("offline");
    }).catch((e: unknown) => e);
    expect((network as BookingException).bookingCode).toBe(
      "IMPORT_UNAVAILABLE",
    );

    const server = await importFromCalendly("t", async () =>
      respond({}, 500),
    ).catch((e: unknown) => e);
    expect((server as BookingException).bookingCode).toBe("IMPORT_UNAVAILABLE");
  });

  it("logs an unreadable response as an error, without the token", async () => {
    const logError = spyOn(
      Logger("app:booking.calendly-import"),
      "error",
    ).mockImplementation(() => Logger("app:booking.calendly-import"));
    try {
      const error = await importFromCalendly("secret-token", async () =>
        respond({ resource: { name: "No uri here" } }),
      ).catch((e: unknown) => e);

      expect((error as BookingException).bookingCode).toBe(
        "IMPORT_UNAVAILABLE",
      );
      expect(logError).toHaveBeenCalledTimes(1);
      const logged = JSON.stringify(logError.mock.calls[0]);
      expect(logged).toContain("/users/me");
      expect(logged).toContain("resource.uri");
      expect(logged).not.toContain("secret-token");
    } finally {
      logError.mockRestore();
    }
  });
});
