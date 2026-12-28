import {
  type ComputeBookingSlotsInput,
  computeBookingSlots,
  mergeBookingBusyIntervals,
} from "@core/booking/compute-booking-slots";
import { describe, expect, it } from "bun:test";

const denver = "America/Denver";

const baseInput = (
  overrides: Partial<ComputeBookingSlotsInput> = {},
): ComputeBookingSlotsInput => ({
  timeZone: denver,
  durationMinutes: 30,
  weeklyAvailability: [
    { weekday: 1, start: "09:00", end: "12:00" },
    { weekday: 3, start: "09:00", end: "12:00" },
  ],
  minNoticeHours: 0,
  maxHorizonDays: 60,
  busyIntervals: [],
  now: new Date("2026-09-01T12:00:00.000Z"),
  windowStart: new Date("2026-09-07T06:00:00.000Z"),
  windowEnd: new Date("2026-09-14T06:00:00.000Z"),
  ...overrides,
});

describe("mergeBookingBusyIntervals", () => {
  it("merges overlapping and touching half-open intervals", () => {
    const start = new Date("2026-09-07T10:00:00.000Z");
    const mid = new Date("2026-09-07T11:00:00.000Z");
    const end = new Date("2026-09-07T12:00:00.000Z");

    expect(
      mergeBookingBusyIntervals([
        { start, end: mid },
        { start: mid, end },
      ]),
    ).toEqual([{ start, end }]);
  });
});

describe("computeBookingSlots", () => {
  it("returns half-hour starts for a 30-minute meeting on Mon/Wed", () => {
    const slots = computeBookingSlots(baseInput());

    const mondayStarts = slots.filter((slot) => slot.startsWith("2026-09-07"));
    const wednesdayStarts = slots.filter((slot) =>
      slot.startsWith("2026-09-09"),
    );

    expect(mondayStarts).toEqual([
      "2026-09-07T15:00:00Z",
      "2026-09-07T15:30:00Z",
      "2026-09-07T16:00:00Z",
      "2026-09-07T16:30:00Z",
      "2026-09-07T17:00:00Z",
      "2026-09-07T17:30:00Z",
    ]);
    expect(wednesdayStarts).toEqual(
      mondayStarts.map((slot) => slot.replace("2026-09-07", "2026-09-09")),
    );
  });

  it("steps by 15 minutes for a 15-minute meeting", () => {
    const slots = computeBookingSlots(
      baseInput({
        durationMinutes: 15,
        windowEnd: new Date("2026-09-08T06:00:00.000Z"),
        weeklyAvailability: [{ weekday: 1, start: "09:00", end: "10:00" }],
      }),
    );

    expect(slots).toEqual([
      "2026-09-07T15:00:00Z",
      "2026-09-07T15:15:00Z",
      "2026-09-07T15:30:00Z",
      "2026-09-07T15:45:00Z",
    ]);
  });

  it("caps the step at 30 minutes for a 60-minute meeting", () => {
    const slots = computeBookingSlots(
      baseInput({
        durationMinutes: 60,
        windowEnd: new Date("2026-09-08T06:00:00.000Z"),
        weeklyAvailability: [{ weekday: 1, start: "09:00", end: "11:00" }],
      }),
    );

    expect(slots).toEqual([
      "2026-09-07T15:00:00Z",
      "2026-09-07T15:30:00Z",
      "2026-09-07T16:00:00Z",
    ]);
  });

  it("returns no slots when weekly availability is empty", () => {
    expect(
      computeBookingSlots(
        baseInput({
          weeklyAvailability: [],
        }),
      ),
    ).toEqual([]);
  });

  it("offers adjacent 30-minute slots on both sides of a busy interval", () => {
    const slots = computeBookingSlots(
      baseInput({
        busyIntervals: [
          {
            start: new Date("2026-09-07T16:00:00.000Z"),
            end: new Date("2026-09-07T17:00:00.000Z"),
          },
        ],
        windowStart: new Date("2026-09-07T06:00:00.000Z"),
        windowEnd: new Date("2026-09-08T06:00:00.000Z"),
        weeklyAvailability: [{ weekday: 1, start: "09:00", end: "12:00" }],
      }),
    );

    expect(slots).toContain("2026-09-07T15:30:00Z");
    expect(slots).toContain("2026-09-07T17:00:00Z");
    expect(slots).not.toContain("2026-09-07T16:00:00Z");
    expect(slots).not.toContain("2026-09-07T16:30:00Z");
  });

  it("keeps the buffer free on both sides of a busy interval", () => {
    const slots = computeBookingSlots(
      baseInput({
        bufferMinutes: 15,
        busyIntervals: [
          {
            start: new Date("2026-09-07T16:00:00.000Z"),
            end: new Date("2026-09-07T16:30:00.000Z"),
          },
        ],
        windowEnd: new Date("2026-09-08T06:00:00.000Z"),
      }),
    );

    expect(slots).toEqual([
      "2026-09-07T15:00:00Z",
      "2026-09-07T17:00:00Z",
      "2026-09-07T17:30:00Z",
    ]);
  });

  it("closes a host-local day once it reaches the daily booking limit", () => {
    // 23:00 Monday in Denver is already Tuesday in UTC; it still fills Monday.
    const lateMondayBooking = {
      start: new Date("2026-09-08T05:00:00.000Z"),
      end: new Date("2026-09-08T05:30:00.000Z"),
    };
    const slots = computeBookingSlots(
      baseInput({ dailyBookingLimit: 1, bookings: [lateMondayBooking] }),
    );

    expect(slots.some((slot) => slot.startsWith("2026-09-07"))).toBe(false);
    expect(slots.filter((slot) => slot.startsWith("2026-09-09"))).toHaveLength(
      6,
    );
  });

  it("keeps a day open while it is under the daily booking limit", () => {
    const slots = computeBookingSlots(
      baseInput({
        dailyBookingLimit: 2,
        bookings: [
          {
            start: new Date("2026-09-07T15:00:00.000Z"),
            end: new Date("2026-09-07T15:30:00.000Z"),
          },
        ],
      }),
    );

    expect(slots).toContain("2026-09-07T17:00:00Z");
  });

  it("offers nothing on a host-local day off", () => {
    const slots = computeBookingSlots(
      baseInput({ timeOff: [{ start: "2026-09-07", end: "2026-09-07" }] }),
    );

    expect(slots.some((slot) => slot.startsWith("2026-09-07"))).toBe(false);
    expect(slots.filter((slot) => slot.startsWith("2026-09-09"))).toHaveLength(
      6,
    );
  });

  it("blocks every day of a time-off range, both ends included", () => {
    const slots = computeBookingSlots(
      baseInput({ timeOff: [{ start: "2026-09-07", end: "2026-09-09" }] }),
    );

    expect(slots).toEqual([]);
  });

  it("leaves days outside time off bookable", () => {
    const slots = computeBookingSlots(
      baseInput({
        timeOff: [
          { start: "2026-09-01", end: "2026-09-06" },
          { start: "2026-09-08", end: "2026-09-08" },
        ],
      }),
    );

    expect(slots).toHaveLength(12);
  });

  it("enforces minimum notice", () => {
    const slots = computeBookingSlots(
      baseInput({
        minNoticeHours: 4,
        now: new Date("2026-09-07T14:30:00.000Z"),
        windowStart: new Date("2026-09-07T06:00:00.000Z"),
        windowEnd: new Date("2026-09-08T06:00:00.000Z"),
        weeklyAvailability: [{ weekday: 1, start: "09:00", end: "17:00" }],
      }),
    );

    expect(slots.every((slot) => slot >= "2026-09-07T18:30:00.000Z")).toBe(
      true,
    );
    expect(slots).toContain("2026-09-07T18:30:00Z");
  });

  it("respects the 60-day horizon", () => {
    const slots = computeBookingSlots(
      baseInput({
        now: new Date("2026-09-01T00:00:00.000Z"),
        maxHorizonDays: 60,
        windowStart: new Date("2026-11-01T06:00:00.000Z"),
        windowEnd: new Date("2026-11-02T06:00:00.000Z"),
        weeklyAvailability: [{ weekday: 7, start: "09:00", end: "10:00" }],
      }),
    );

    expect(slots).toEqual([]);
  });

  it("does not duplicate instants across DST fall-back", () => {
    const slots = computeBookingSlots(
      baseInput({
        timeZone: "America/New_York",
        now: new Date("2026-10-25T00:00:00.000Z"),
        windowStart: new Date("2026-11-01T04:00:00.000Z"),
        windowEnd: new Date("2026-11-02T08:00:00.000Z"),
        weeklyAvailability: [{ weekday: 7, start: "01:00", end: "03:30" }],
        durationMinutes: 30,
      }),
    );

    // Ambiguous 01:00-01:30 use the earlier EDT offset. The repeated EST hour
    // is not a second grid; 02:00 is the first unique post-fold wall time.
    expect(slots).toEqual([
      "2026-11-01T05:00:00Z",
      "2026-11-01T05:30:00Z",
      "2026-11-01T07:00:00Z",
      "2026-11-01T07:30:00Z",
      "2026-11-01T08:00:00Z",
    ]);
    expect(new Set(slots).size).toBe(slots.length);
  });

  it("returns no slots for a nonexistent spring-forward availability interval", () => {
    const slots = computeBookingSlots(
      baseInput({
        timeZone: "America/New_York",
        now: new Date("2026-03-01T00:00:00.000Z"),
        windowStart: new Date("2026-03-08T05:00:00.000Z"),
        windowEnd: new Date("2026-03-09T08:00:00.000Z"),
        weeklyAvailability: [{ weekday: 7, start: "02:00", end: "02:30" }],
        durationMinutes: 30,
      }),
    );

    expect(slots).toEqual([]);
  });

  it("keeps exact UTC starts around the spring-forward gap", () => {
    const slots = computeBookingSlots(
      baseInput({
        timeZone: "America/New_York",
        now: new Date("2026-03-01T00:00:00.000Z"),
        windowStart: new Date("2026-03-08T05:00:00.000Z"),
        windowEnd: new Date("2026-03-09T08:00:00.000Z"),
        weeklyAvailability: [{ weekday: 7, start: "01:00", end: "04:00" }],
        durationMinutes: 30,
      }),
    );

    expect(slots).toEqual([
      "2026-03-08T06:00:00Z",
      "2026-03-08T06:30:00Z",
      "2026-03-08T07:00:00Z",
      "2026-03-08T07:30:00Z",
    ]);
  });

  it("rejects a duration that would end outside hours after the spring gap", () => {
    const slots = computeBookingSlots(
      baseInput({
        timeZone: "America/New_York",
        now: new Date("2026-03-01T00:00:00.000Z"),
        windowStart: new Date("2026-03-08T05:00:00.000Z"),
        windowEnd: new Date("2026-03-09T08:00:00.000Z"),
        weeklyAvailability: [{ weekday: 7, start: "01:30", end: "02:30" }],
        durationMinutes: 30,
      }),
    );

    expect(slots).toEqual([]);
  });
});

describe("computeBookingSlots with offered windows", () => {
  it("offers only inside the windows, even outside weekly hours", () => {
    const slots = computeBookingSlots(
      baseInput({
        // Monday Sep 7, 2:00 to 3:15 PM Denver: after the 9 to 12 hours.
        offeredWindows: [
          {
            start: new Date("2026-09-07T20:00:00.000Z"),
            end: new Date("2026-09-07T21:15:00.000Z"),
          },
        ],
      }),
    );
    expect(slots).toEqual(["2026-09-07T20:00:00Z", "2026-09-07T20:30:00Z"]);
  });

  it("keeps offered times bookable over busy events, buffer and minimum notice", () => {
    const slots = computeBookingSlots(
      baseInput({
        now: new Date("2026-09-07T19:00:00.000Z"),
        minNoticeHours: 1,
        bufferMinutes: 15,
        offeredWindows: [
          {
            start: new Date("2026-09-07T19:30:00.000Z"),
            end: new Date("2026-09-07T21:00:00.000Z"),
          },
        ],
        // A placeholder event under the whole offered time.
        busyIntervals: [
          {
            start: new Date("2026-09-07T19:00:00.000Z"),
            end: new Date("2026-09-07T22:00:00.000Z"),
          },
        ],
      }),
    );
    expect(slots).toEqual([
      "2026-09-07T19:30:00Z",
      "2026-09-07T20:00:00Z",
      "2026-09-07T20:30:00Z",
    ]);
  });

  it("still skips offered times someone already booked", () => {
    const booked = {
      start: new Date("2026-09-07T20:00:00.000Z"),
      end: new Date("2026-09-07T20:30:00.000Z"),
    };
    const slots = computeBookingSlots(
      baseInput({
        now: new Date("2026-09-07T19:00:00.000Z"),
        offeredWindows: [
          {
            start: new Date("2026-09-07T19:30:00.000Z"),
            end: new Date("2026-09-07T21:00:00.000Z"),
          },
        ],
        bookings: [booked],
        busyIntervals: [booked],
      }),
    );
    expect(slots).toEqual(["2026-09-07T19:30:00Z", "2026-09-07T20:30:00Z"]);
  });

  it("drops offered times that have already started", () => {
    const slots = computeBookingSlots(
      baseInput({
        now: new Date("2026-09-07T20:10:00.000Z"),
        offeredWindows: [
          {
            start: new Date("2026-09-07T20:00:00.000Z"),
            end: new Date("2026-09-07T21:00:00.000Z"),
          },
        ],
      }),
    );
    expect(slots).toEqual(["2026-09-07T20:30:00Z"]);
  });
});
