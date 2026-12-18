import { type GridEvent } from "@web/common/types/web.event.types";
import {
  type GridPointerSlot,
  pointerCreateRange,
  pointerEventSchedule,
} from "./pointer-schedule";
import { describe, expect, it } from "bun:test";

const slot = (
  date: string,
  minute = 0,
  row: GridPointerSlot["row"] = "timed",
): GridPointerSlot => ({ date, minute, row, key: date });
const zone = "UTC";

describe("pointer schedules", () => {
  it("snaps a backwards timed selection and uses midnight as an exclusive end", () => {
    const date = "2026-05-04";
    expect(
      pointerCreateRange(slot(date, 1438), slot(date, 1382), zone),
    ).toEqual({
      startDate: "2026-05-04T23:00:00Z",
      endDate: "2026-05-04T23:45:00Z",
      isAllDay: false,
    });
    expect(
      pointerCreateRange(slot(date, 1380), slot(date, 1438), zone)?.endDate,
    ).toBe("2026-05-05T00:00:00Z");
  });

  it("can drag through the last visible hour on spring-forward", () => {
    const date = "2027-03-14";
    expect(
      pointerCreateRange(slot(date, 1380), slot(date, 1438), "America/Denver"),
    ).toEqual({
      startDate: "2027-03-14T23:00:00-06:00",
      endDate: "2027-03-15T00:00:00-06:00",
      isAllDay: false,
    });
  });

  it("retains the grabbed offset and the exact duration when moving dates", () => {
    const event = {
      startDate: "2026-05-04T10:03:00Z",
      endDate: "2026-05-04T10:50:00Z",
      isAllDay: false,
    } as GridEvent;
    expect(
      pointerEventSchedule({
        event,
        from: slot("2026-05-04", 627),
        to: slot("2026-05-05", 657),
        zone,
      }),
    ).toMatchObject({
      startDate: "2026-05-05T10:33:00Z",
      endDate: "2026-05-05T11:20:00Z",
    });
  });

  it("flips the dragged edge past the stationary edge", () => {
    const date = "2026-05-04";
    const event = {
      startDate: `${date}T10:00:00Z`,
      endDate: `${date}T11:00:00Z`,
      isAllDay: false,
    } as GridEvent;
    expect(
      pointerEventSchedule({
        event,
        from: slot(date, 660),
        to: slot(date, 570),
        edge: "end",
        zone,
      }),
    ).toMatchObject({
      startDate: `${date}T09:30:00Z`,
      endDate: `${date}T10:00:00Z`,
    });
  });

  it("preserves all-day spans grabbed in the middle and converts between rows", () => {
    const first = "2026-05-04";
    const event = {
      startDate: "2026-05-01",
      endDate: "2026-05-06",
      isAllDay: true,
    } as GridEvent;
    const allDay = slot(first, 0, "all-day");
    expect(
      pointerEventSchedule({
        event,
        from: allDay,
        to: slot("2026-05-07", 0, "all-day"),
        zone,
      }),
    ).toMatchObject({
      startDate: "2026-05-04",
      endDate: "2026-05-09",
      isAllDay: true,
    });
    const timed = slot(first, 600);
    const converted = pointerEventSchedule({
      event,
      from: allDay,
      to: timed,
      zone,
    });
    expect(converted).toMatchObject({
      startDate: `${first}T10:00:00Z`,
      endDate: `${first}T11:00:00Z`,
      isAllDay: false,
    });
    if (!converted) throw new Error("No timed schedule");
    expect(
      pointerEventSchedule({ event: converted, from: timed, to: allDay, zone }),
    ).toMatchObject({
      startDate: first,
      endDate: "2026-05-05",
      isAllDay: true,
    });
  });
});
