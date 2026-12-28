import { sameGridSchedule } from "@web/grid/interaction/grid-schedule-match";
import { describe, expect, it } from "bun:test";

const timed = {
  startDate: "2026-12-28T10:00:00-06:00",
  endDate: "2026-12-28T11:00:00-06:00",
  isAllDay: false,
  calendarId: "cal-1",
};

describe("sameGridSchedule", () => {
  it("treats the same instants in another zone as the same place", () => {
    expect(
      sameGridSchedule(timed, {
        ...timed,
        startDate: "2026-12-28T09:00:00-07:00",
        endDate: "2026-12-28T17:00:00.000Z",
      }),
    ).toBe(true);
  });

  it("sees a real move", () => {
    expect(
      sameGridSchedule(timed, {
        ...timed,
        startDate: "2026-12-28T10:30:00-06:00",
      }),
    ).toBe(false);
  });

  it("sees a calendar or all-day change", () => {
    expect(sameGridSchedule(timed, { ...timed, calendarId: "cal-2" })).toBe(
      false,
    );
    expect(sameGridSchedule(timed, { ...timed, isAllDay: true })).toBe(false);
  });

  it("compares all-day dates", () => {
    const allDay = {
      startDate: "2026-12-28",
      endDate: "2026-12-29",
      isAllDay: true,
      calendarId: undefined,
    };
    expect(sameGridSchedule(allDay, { ...allDay, calendarId: null })).toBe(
      true,
    );
    expect(sameGridSchedule(allDay, { ...allDay, endDate: "2026-12-30" })).toBe(
      false,
    );
  });
});
