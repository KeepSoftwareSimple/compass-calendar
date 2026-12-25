import {
  type BookingDurationMinutes,
  type BookingTimeOff,
  localTimeToMinutes,
  type WeeklyAvailability,
} from "@core/types/booking.contracts";
import dayjs from "@core/util/date/dayjs";

/**
 * Start times step by the meeting length, capped at half an hour: 15-minute
 * meetings start every 15 minutes, longer ones on the hour and half hour.
 */
const MAX_SLOT_STEP_MINUTES = 30;

/** Half-open [start, end) busy interval on the UTC instant axis. */
export interface BookingBusyInterval {
  start: Date;
  end: Date;
}

export interface ComputeBookingSlotsInput {
  timeZone: string;
  durationMinutes: BookingDurationMinutes;
  weeklyAvailability: WeeklyAvailability;
  minNoticeHours: number;
  maxHorizonDays: number;
  /** Minutes kept free on both sides of every busy interval. */
  bufferMinutes?: number;
  /** Most bookings per host-local day; omitted or null means no limit. */
  dailyBookingLimit?: number | null;
  /** Host-local date ranges, inclusive, with no bookable time at all. */
  timeOff?: BookingTimeOff;
  /**
   * Confirmed bookings, counted per host-local day against
   * `dailyBookingLimit`. Pass every booking on the days the window touches.
   */
  bookings?: readonly BookingBusyInterval[];
  busyIntervals: readonly BookingBusyInterval[];
  now: Date;
  windowStart: Date;
  windowEnd: Date;
  /**
   * Times the host picked to share (a one-time link with offered times).
   * When set, these replace weekly hours, time off and the daily limit;
   * busy calendars, buffer and minimum notice still apply.
   */
  offeredWindows?: readonly BookingBusyInterval[];
}

// Matches packages/sync/src/domain/busy-query.service.ts mergeBusyIntervals:
// half-open [start, end), overlapping and touching intervals merge.
export const mergeBookingBusyIntervals = (
  intervals: readonly BookingBusyInterval[],
): BookingBusyInterval[] => {
  const sorted = intervals
    .filter((interval) => interval.end.getTime() > interval.start.getTime())
    .sort(
      (left, right) =>
        left.start.getTime() - right.start.getTime() ||
        left.end.getTime() - right.end.getTime(),
    );

  const merged: BookingBusyInterval[] = [];
  for (const current of sorted) {
    const last = merged[merged.length - 1];
    if (last && current.start.getTime() <= last.end.getTime()) {
      if (current.end.getTime() > last.end.getTime()) {
        last.end = current.end;
      }
    } else {
      merged.push({ start: current.start, end: current.end });
    }
  }
  return merged;
};

const toIsoWeekday = (localDay: dayjs.Dayjs): number => {
  const day = localDay.day();
  return day === 0 ? 7 : day;
};

const slotOverlapsBlockedInterval = (
  slotStart: Date,
  slotEnd: Date,
  blockedStart: Date,
  blockedEnd: Date,
): boolean =>
  slotStart.getTime() < blockedEnd.getTime() &&
  slotEnd.getTime() > blockedStart.getTime();

const isSlotBlocked = (
  slotStart: Date,
  slotEnd: Date,
  blockedIntervals: readonly BookingBusyInterval[],
): boolean =>
  blockedIntervals.some((interval) =>
    slotOverlapsBlockedInterval(
      slotStart,
      slotEnd,
      interval.start,
      interval.end,
    ),
  );

const availabilityForWeekday = (
  weeklyAvailability: WeeklyAvailability,
  weekday: number,
) => weeklyAvailability.filter((interval) => interval.weekday === weekday);

const DAY_MS = 24 * 60 * 60 * 1000;

// Resolve a wall clock in `timeZone` to a UTC instant without consulting the
// current clock. dayjs.tz seeds its guess from Date.now(), so an ambiguous
// fall-back wall time resolved through it silently changes which of the two
// real instants it returns once the machine crosses the transition. That made
// identical pinned inputs produce different slots before and after a fall-back
// boundary.
//
// Instead, probe the offsets a day either side of the naive instant, which
// bracket any single transition, and try them in chronological order:
//   - Ambiguous fall-back times take the earlier (pre-transition) offset.
//     The repeated wall clock is not a second grid point, and seenStarts
//     drops any UTC collision.
//   - Nonexistent spring-forward times (02:00 EST → 03:00 EDT) match neither
//     candidate's round-trip, so the gap is dropped.
const localWallInstant = (wallStart: string, timeZone: string) => {
  const naive = dayjs.utc(wallStart, "YYYY-MM-DD HH:mm");
  if (!naive.isValid()) {
    return null;
  }

  const naiveMs = naive.valueOf();
  const earlierOffset = dayjs(naiveMs - DAY_MS)
    .tz(timeZone)
    .utcOffset();
  const laterOffset = dayjs(naiveMs + DAY_MS)
    .tz(timeZone)
    .utcOffset();
  const candidateOffsets =
    earlierOffset === laterOffset
      ? [earlierOffset]
      : [earlierOffset, laterOffset];

  for (const offsetMinutes of candidateOffsets) {
    const candidate = dayjs(naiveMs - offsetMinutes * 60 * 1000).tz(timeZone);
    if (candidate.format("YYYY-MM-DD HH:mm") === wallStart) {
      return candidate;
    }
  }

  return null;
};

const countBookingsByLocalDate = (
  bookings: readonly BookingBusyInterval[],
  timeZone: string,
): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const booking of bookings) {
    const localDate = dayjs(booking.start).tz(timeZone).format("YYYY-MM-DD");
    counts.set(localDate, (counts.get(localDate) ?? 0) + 1);
  }
  return counts;
};

/**
 * Pure slot engine: weekly hours, time off, busy/reservation overlap plus
 * buffer, daily booking limit, min notice, and horizon. Returns UTC instants valid
 * as slot starts.
 */
export const computeBookingSlots = (
  input: ComputeBookingSlotsInput,
): string[] => {
  const {
    timeZone,
    durationMinutes,
    weeklyAvailability,
    minNoticeHours,
    maxHorizonDays,
    bufferMinutes = 0,
    dailyBookingLimit = null,
    timeOff = [],
    bookings = [],
    busyIntervals,
    now,
    windowStart,
    windowEnd,
    offeredWindows,
  } = input;

  if (offeredWindows) {
    return computeOfferedSlots(input, offeredWindows);
  }

  if (weeklyAvailability.length === 0) {
    return [];
  }

  const slotStepMinutes = Math.min(durationMinutes, MAX_SLOT_STEP_MINUTES);
  const durationMs = durationMinutes * 60_000;
  const minNoticeMs = minNoticeHours * 60 * 60_000;
  const horizonEnd = dayjs(now).add(maxHorizonDays, "day").toDate();

  const bufferMs = bufferMinutes * 60_000;
  const blockedIntervals = mergeBookingBusyIntervals(
    busyIntervals.map((interval) => ({
      start: new Date(interval.start.getTime() - bufferMs),
      end: new Date(interval.end.getTime() + bufferMs),
    })),
  );
  const bookingsByLocalDate = countBookingsByLocalDate(bookings, timeZone);

  const slots: string[] = [];
  const seenStarts = new Set<number>();

  let dayCursor = dayjs(windowStart).tz(timeZone).startOf("day");
  const lastDay = dayjs(windowEnd).tz(timeZone).startOf("day");

  while (dayCursor.isSameOrBefore(lastDay, "day")) {
    const weekday = toIsoWeekday(dayCursor);
    const localDate = dayCursor.format("YYYY-MM-DD");
    const dayIsFull =
      dailyBookingLimit !== null &&
      (bookingsByLocalDate.get(localDate) ?? 0) >= dailyBookingLimit;
    const dayIsOff = timeOff.some(
      (range) => localDate >= range.start && localDate <= range.end,
    );
    const dayAvailability =
      dayIsFull || dayIsOff
        ? []
        : availabilityForWeekday(weeklyAvailability, weekday);

    for (const interval of dayAvailability) {
      const intervalStartMinutes = localTimeToMinutes(interval.start);
      const intervalEndMinutes = localTimeToMinutes(interval.end);
      let minuteCursor = intervalStartMinutes;

      while (minuteCursor + durationMinutes <= intervalEndMinutes) {
        const hours = Math.floor(minuteCursor / 60);
        const minutes = minuteCursor % 60;
        const wallStart = `${localDate} ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
        const localStart = localWallInstant(wallStart, timeZone);
        if (!localStart) {
          minuteCursor += slotStepMinutes;
          continue;
        }

        const slotStart = localStart.toDate();
        const slotEnd = new Date(slotStart.getTime() + durationMs);
        const localEnd = dayjs(slotEnd).tz(timeZone);
        const endMinutes = localEnd.hour() * 60 + localEnd.minute();
        if (
          localEnd.format("YYYY-MM-DD") !== localDate ||
          endMinutes > intervalEndMinutes
        ) {
          minuteCursor += slotStepMinutes;
          continue;
        }

        const slotStartMs = slotStart.getTime();

        if (
          slotStartMs >= windowStart.getTime() &&
          slotStartMs < windowEnd.getTime() &&
          slotStartMs >= now.getTime() + minNoticeMs &&
          slotStartMs < horizonEnd.getTime() &&
          !isSlotBlocked(slotStart, slotEnd, blockedIntervals) &&
          !seenStarts.has(slotStartMs)
        ) {
          seenStarts.add(slotStartMs);
          slots.push(localStart.utc().format());
        }

        minuteCursor += slotStepMinutes;
      }
    }

    dayCursor = dayCursor.add(1, "day");
  }

  slots.sort();
  return slots;
};

/**
 * Slots inside the host's offered windows: starts step from each window's
 * start by the meeting length (capped at 30 minutes) and must end inside it.
 * The host picked these times by hand, so weekly hours, time off, the daily
 * limit and minimum notice don't apply: a time offered for this evening stays
 * bookable until it starts. Busy time and bookings still apply, so a meeting
 * added since can't be double booked.
 */
const computeOfferedSlots = (
  input: ComputeBookingSlotsInput,
  offeredWindows: readonly BookingBusyInterval[],
): string[] => {
  const {
    durationMinutes,
    bufferMinutes = 0,
    busyIntervals,
    now,
    windowStart,
    windowEnd,
  } = input;
  const slotStepMs = Math.min(durationMinutes, MAX_SLOT_STEP_MINUTES) * 60_000;
  const durationMs = durationMinutes * 60_000;
  const earliestStartMs = now.getTime();
  const bufferMs = bufferMinutes * 60_000;
  const blockedIntervals = mergeBookingBusyIntervals(
    busyIntervals.map((interval) => ({
      start: new Date(interval.start.getTime() - bufferMs),
      end: new Date(interval.end.getTime() + bufferMs),
    })),
  );

  const starts = new Set<number>();
  for (const offered of mergeBookingBusyIntervals(offeredWindows)) {
    for (
      let startMs = offered.start.getTime();
      startMs + durationMs <= offered.end.getTime();
      startMs += slotStepMs
    ) {
      const slotStart = new Date(startMs);
      const slotEnd = new Date(startMs + durationMs);
      if (
        startMs >= windowStart.getTime() &&
        startMs < windowEnd.getTime() &&
        startMs >= earliestStartMs &&
        !isSlotBlocked(slotStart, slotEnd, blockedIntervals)
      ) {
        starts.add(startMs);
      }
    }
  }

  return [...starts]
    .sort((left, right) => left - right)
    .map((startMs) => dayjs(startMs).utc().format());
};
