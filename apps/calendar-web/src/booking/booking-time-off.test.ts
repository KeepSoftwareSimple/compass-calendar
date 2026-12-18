import { BOOKING_MAX_TIME_OFF_RANGES } from "@core/types/booking.contracts";
import {
  addTimeOff,
  canAddTimeOff,
  removeTimeOff,
  todayInTimeZone,
  updateTimeOff,
} from "@web/booking/booking-time-off";
import { describe, expect, it } from "bun:test";

const today = "2027-01-10";

describe("booking time off", () => {
  it("reads today in the page's time zone", () => {
    const now = new Date("2027-01-10T03:00:00.000Z");
    expect(todayInTimeZone("UTC", now)).toBe("2027-01-10");
    expect(todayInTimeZone("America/Chicago", now)).toBe("2027-01-09");
  });

  it("adds a one-day range for today and drops ranges that ended", () => {
    expect(
      addTimeOff([{ start: "2027-01-01", end: "2027-01-02" }], today),
    ).toEqual([{ start: today, end: today }]);
  });

  it("moves the last day along when the first day passes it", () => {
    const value = [{ start: "2027-02-01", end: "2027-02-03" }];
    expect(updateTimeOff(value, 0, "start", "2027-02-05", today)).toEqual([
      { start: "2027-02-05", end: "2027-02-05" },
    ]);
  });

  it("moves the first day back when the last day is set before it", () => {
    const value = [{ start: "2027-02-05", end: "2027-02-07" }];
    expect(updateTimeOff(value, 0, "end", "2027-02-02", today)).toEqual([
      { start: "2027-02-02", end: "2027-02-02" },
    ]);
  });

  it("ignores a cleared date", () => {
    const value = [{ start: "2027-02-05", end: "2027-02-07" }];
    expect(updateTimeOff(value, 0, "end", "", today)).toBe(value);
  });

  it("removes one range", () => {
    const value = [
      { start: "2027-02-01", end: "2027-02-01" },
      { start: "2027-03-01", end: "2027-03-02" },
    ];
    expect(removeTimeOff(value, 0, today)).toEqual([value[1]]);
  });

  it("stops adding at the cap, not counting ended ranges", () => {
    const full = Array.from({ length: BOOKING_MAX_TIME_OFF_RANGES }, () => ({
      start: "2027-02-01",
      end: "2027-02-01",
    }));
    expect(canAddTimeOff(full, today)).toBe(false);
    expect(
      canAddTimeOff(
        full.map(() => ({ start: "2027-01-01", end: "2027-01-01" })),
        today,
      ),
    ).toBe(true);
  });
});
