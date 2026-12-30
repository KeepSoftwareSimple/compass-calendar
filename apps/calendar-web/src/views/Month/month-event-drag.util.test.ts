import { type GridEvent } from "@web/common/types/web.event.types";
import {
  monthDragDayDelta,
  monthDragMovedEvent,
  monthEventDays,
} from "@web/views/Month/month-event-drag.util";
import { describe, expect, it } from "bun:test";

const timedEvent: GridEvent = {
  _id: "evt-1",
  endDate: "2026-05-05T10:30:00.000-06:00",
  isAllDay: false,
  startDate: "2026-05-05T09:30:00.000-06:00",
  title: "Stand-up",
} as GridEvent;

describe("monthDragDayDelta", () => {
  it("returns zero for the same calendar day", () => {
    expect(monthDragDayDelta("2026-05-05", "2026-05-05")).toBe(0);
  });

  it("counts whole-day steps between grid cells", () => {
    expect(monthDragDayDelta("2026-05-05", "2026-05-12")).toBe(7);
    expect(monthDragDayDelta("2026-05-05", "2026-04-28")).toBe(-7);
  });
});

describe("monthDragMovedEvent", () => {
  it("shifts timed events by whole days without changing clock time", () => {
    const moved = monthDragMovedEvent(timedEvent, 2);
    expect(moved?.startDate.startsWith("2026-05-07T")).toBe(true);
    expect(moved?.endDate.startsWith("2026-05-07T")).toBe(true);
    const durationMs =
      new Date(moved!.endDate).getTime() - new Date(moved!.startDate).getTime();
    expect(durationMs).toBe(60 * 60 * 1000);
  });

  it("returns null when the delta is zero", () => {
    expect(monthDragMovedEvent(timedEvent, 0)).toBeNull();
  });

  it("preserves multi-day all-day span length", () => {
    const span = {
      ...timedEvent,
      isAllDay: true,
      startDate: "2026-05-05",
      endDate: "2026-05-08",
    } as GridEvent;
    const moved = monthDragMovedEvent(span, 3);
    expect(moved?.startDate).toBe("2026-05-08");
    expect(moved?.endDate).toBe("2026-05-11");
  });
});

describe("events past midnight", () => {
  const overnight = {
    ...timedEvent,
    startDate: "2026-05-07T23:00:00.000Z",
    endDate: "2026-05-08T01:00:00.000Z",
  } as GridEvent;

  it("moves an overnight event instead of dropping the change", () => {
    const moved = monthDragMovedEvent(overnight, 3);
    expect(new Date(moved!.startDate).toISOString()).toBe(
      "2026-05-10T23:00:00.000Z",
    );
    expect(new Date(moved!.endDate).toISOString()).toBe(
      "2026-05-11T01:00:00.000Z",
    );
  });

  it("covers every day an all-day event draws on", () => {
    expect(
      monthEventDays({
        ...timedEvent,
        isAllDay: true,
        startDate: "2026-05-05",
        endDate: "2026-05-08",
      } as GridEvent),
    ).toEqual({ first: "2026-05-05", last: "2026-05-07" });
  });
});
