import { type CalendarId } from "@core/types/domain-primitives";
import {
  atCivilTime,
  civilDayLengthMinutes,
  gridMinutesFromCivilMidnight,
  startOfCivilDay,
} from "@core/util/date/civil-day";
import dayjs from "@core/util/date/dayjs";
import { type GridEvent } from "@web/common/types/web.event.types";
import { GRID_TIME_STEP } from "@web/grid/grid.constants";

export type GridPointerSlot = {
  date: string;
  row: "all-day" | "timed";
  minute: number;
  key: string;
};

export type PointerResizeEdge = "start" | "end";

const DAY_FORMAT = "YYYY-MM-DD";
export const shiftPointerDate = (date: string, delta: number) =>
  dayjs.utc(date).add(delta, "day").format(DAY_FORMAT);
const dayDelta = (start: string, end: string) =>
  dayjs.utc(end).diff(dayjs.utc(start), "day");
const snap = (minutes: number) =>
  Math.round(minutes / GRID_TIME_STEP) * GRID_TIME_STEP;
const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(n, high));

// Keep the same coordinate model as event positioning. Prefer the ordinary
// wall-clock instant, but retain the distinct repeated hour on fall-back.
export function gridPointerInstant(date: string, minute: number, zone: string) {
  const midnight = startOfCivilDay(date, zone);
  const length = civilDayLengthMinutes(date, zone);
  if (minute >= length) return startOfCivilDay(shiftPointerDate(date, 1), zone);
  const elapsed = dayjs(midnight.valueOf() + minute * 60_000).tz(zone);
  const wall =
    minute < 1440
      ? atCivilTime(date, zone, Math.floor(minute / 60), minute % 60)
      : elapsed;
  return gridMinutesFromCivilMidnight(elapsed, zone) === minute
    ? elapsed
    : wall;
}

export function pointerCreateRange(
  from: GridPointerSlot,
  to: GridPointerSlot,
  zone: string,
): Pick<GridEvent, "startDate" | "endDate" | "isAllDay"> | null {
  if (from.row !== to.row) return null;
  if (from.row === "all-day") {
    const [first, last] = [from.date, to.date].sort();
    if (!first || !last) return null;
    return {
      startDate: first,
      endDate: shiftPointerDate(last, 1),
      isAllDay: true,
    };
  }
  if (from.date !== to.date || from.key !== to.key) return null;
  const length = civilDayLengthMinutes(from.date, zone);
  const anchor = clamp(snap(from.minute), 0, length - GRID_TIME_STEP);
  const current = clamp(snap(to.minute), 0, length);
  const first = Math.min(anchor, current);
  const last = Math.max(anchor, current, first + GRID_TIME_STEP);
  const start = gridPointerInstant(from.date, first, zone);
  const end = gridPointerInstant(from.date, last, zone);
  if (!end.isAfter(start)) return null;
  return { startDate: start.format(), endDate: end.format(), isAllDay: false };
}

// Old Compass let the dragged edge cross the stationary edge. Always use
// the original edge and anchor so a final pointerup gives the same result.
export function resizePointerRange(
  start: number,
  end: number,
  candidate: number,
  edge: PointerResizeEdge,
  minimum: number,
  low = Number.NEGATIVE_INFINITY,
  high = Number.POSITIVE_INFINITY,
): [number, number] {
  if (edge === "start") {
    if (candidate > end && end + minimum <= high) {
      return [end, clamp(candidate, end + minimum, high)];
    }
    return [clamp(candidate, low, end - minimum), end];
  }
  if (candidate < start && start - minimum >= low) {
    return [clamp(candidate, low, start - minimum), start];
  }
  return [start, clamp(candidate, start + minimum, high)];
}

export function pointerEventSchedule({
  event,
  from,
  to,
  edge,
  calendarId,
  zone,
}: {
  event: GridEvent;
  from: GridPointerSlot;
  to: GridPointerSlot;
  edge?: PointerResizeEdge;
  calendarId?: CalendarId | null;
  zone: string;
}): GridEvent | null {
  if (!event.startDate || !event.endDate) return null;
  const next = calendarId ? { ...event, calendarId } : event;
  if (edge && from.row !== to.row) return null;
  if (to.row === "all-day") {
    if (!event.isAllDay) {
      return {
        ...next,
        isAllDay: true,
        startDate: to.date,
        endDate: shiftPointerDate(to.date, 1),
      };
    }
    const start = event.startDate.slice(0, 10);
    const end = event.endDate.slice(0, 10);
    const duration = Math.max(1, dayDelta(start, end));
    const offset = dayDelta(from.date, to.date);
    if (!edge)
      return {
        ...next,
        startDate: shiftPointerDate(start, offset),
        endDate: shiftPointerDate(start, duration + offset),
      };
    const [a, b] = resizePointerRange(
      0,
      duration,
      (edge === "start" ? 0 : duration) + offset,
      edge,
      1,
    );
    return {
      ...next,
      startDate: shiftPointerDate(start, a),
      endDate: shiftPointerDate(start, b),
    };
  }

  const length = civilDayLengthMinutes(to.date, zone);
  const endOfDay = startOfCivilDay(shiftPointerDate(to.date, 1), zone);
  if (event.isAllDay) {
    const start = gridPointerInstant(
      to.date,
      clamp(snap(to.minute), 0, length - 60),
      zone,
    );
    return {
      ...next,
      isAllDay: false,
      startDate: start.format(),
      endDate: dayjs(start.valueOf() + 60 * 60_000)
        .tz(zone)
        .format(),
    };
  }
  const start = dayjs(event.startDate).tz(zone);
  const end = dayjs(event.endDate).tz(zone);
  const startMinute = gridMinutesFromCivilMidnight(start, zone);
  const duration = end.diff(start, "millisecond");
  if (duration <= 0 || duration > length * 60_000) return null;
  const delta = snap(to.minute - from.minute);
  if (edge) {
    // Resize within the original column, even if the pointer drifts sideways.
    if (from.key !== to.key || from.date !== to.date) return null;
    const endMinute = end.isSame(endOfDay)
      ? length
      : gridMinutesFromCivilMidnight(end, zone);
    const [a, b] = resizePointerRange(
      startMinute,
      endMinute,
      (edge === "start" ? startMinute : endMinute) + delta,
      edge,
      GRID_TIME_STEP,
      0,
      length,
    );
    const newStart =
      a === startMinute ? start : gridPointerInstant(to.date, a, zone);
    const newEnd = b === endMinute ? end : gridPointerInstant(to.date, b, zone);
    return newEnd.isAfter(newStart)
      ? { ...next, startDate: newStart.format(), endDate: newEnd.format() }
      : null;
  }
  const nextMinute = clamp(
    startMinute + delta,
    0,
    Math.floor(length - duration / 60_000),
  );
  let moved =
    to.date === from.date && delta === 0
      ? start
      : gridPointerInstant(to.date, nextMinute, zone);
  if (moved.valueOf() + duration > endOfDay.valueOf()) {
    moved = dayjs(endOfDay.valueOf() - duration).tz(zone);
  }
  return {
    ...next,
    startDate: moved.format(),
    endDate: dayjs(moved.valueOf() + duration)
      .tz(zone)
      .format(),
  };
}
