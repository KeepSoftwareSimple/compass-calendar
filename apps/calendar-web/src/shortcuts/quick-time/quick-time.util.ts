import { atCivilTime } from "@core/util/date/civil-day";
import dayjs, { type Dayjs } from "@core/util/date/dayjs";
import {
  getDayjsByTimeValue,
  parseUserTime,
} from "@web/common/utils/datetime/web.date.util";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";

/** Longest sequence a typed time can be: HHMM. */
export const QUICK_TIME_MAX_DIGITS = 4;

/** Digits, optionally closed by `a` or `p` ("2a" is 2:00 AM, "215p" is 2:15 PM). */
const TYPED_TIME = /^\d{1,4}[ap]?$/;

/** A bare hour of 1 to 6, as H or H:MM: almost always meant as afternoon. */
const LIKELY_AFTERNOON = /^[1-6](\d{2})?$/;

export const isMeridiemKey = (key: string) => key === "a" || key === "p";

/** Four digits that still read as a 12-hour clock, so `a` or `p` may follow ("1030a"). */
const TWELVE_HOUR_HHMM = /^1[0-2][0-5]\d$/;

/**
 * False once the buffer can commit immediately: HHMM that only reads as
 * 24-hour ("1700", "0930"). A 10, 11 or 12 o'clock HHMM waits for a
 * meridiem key, so the `a` in "1030a" closes the time instead of landing on
 * a shortcut after the draft is already made.
 */
export const canQuickTimeBufferGrow = (digits: string) =>
  digits.length < QUICK_TIME_MAX_DIGITS || TWELVE_HOUR_HHMM.test(digits);

/**
 * Resolve a typed digit sequence to a start time on `targetDay`.
 *
 * Bare digits land on the likely half of the day: an hour of 1 to 6 is
 * afternoon ("2" is 14:00, "245" is 14:45), 7 to 11 is morning, 12 is noon,
 * and 13 to 23 are 24-hour. A leading zero keeps it morning ("0245" is
 * 2:45). Nothing is inherited from the current time, so the same keys land
 * on the same hour whatever the clock says and whichever day is focused.
 *
 * A trailing `a` or `p` always wins, the notation the slot chips advertise:
 * "2a" is 2:00, "215p" is 14:15.
 */
export function resolveQuickTimeStart(
  digits: string,
  targetDay: Dayjs,
): Dayjs | null {
  if (!TYPED_TIME.test(digits)) return null;

  const parsed = parseUserTime(
    LIKELY_AFTERNOON.test(digits) ? `${digits}p` : digits,
  );
  if (!parsed) return null;

  const time = getDayjsByTimeValue(parsed.value);
  if (!time.isValid()) return null;

  return atCivilTime(
    targetDay,
    getEffectiveTimeZone(),
    time.hour(),
    time.minute(),
  );
}

/**
 * The sequence a slot chip advertises for `hour`. Midnight has no chip: a
 * typed "0000" still works, but there is no useful shortcut to teach.
 */
export function quickTimeSequenceForHour(hour: number): string | null {
  return hour === 0 ? null : quickTimeSequence(hour, 0);
}

/**
 * The shortest sequence that types `hour:minute`, in the notation the slot
 * chips teach: "3a", "330a", "215p", "1030a".
 */
export function quickTimeSequence(hour: number, minute: number): string {
  const mm = minute ? String(minute).padStart(2, "0") : "";
  return `${hour % 12 || 12}${mm}${hour < 12 ? "a" : "p"}`;
}

const dayIsInView = (day: Dayjs, startOfView: Dayjs, endOfView: Dayjs) =>
  day.isBetween(startOfView, endOfView, "day", "[]");

/**
 * The day a typed time lands on. A focused column (jump-selected day, parked
 * empty-grid click, or the day of the focused event) wins when it is still in
 * view. Otherwise today when the view contains it, else the first visible
 * day, the same fallback createAlldayDraft uses so "create an event" means
 * the same day whichever gesture started it.
 */
export const quickTimeTargetDay = (
  startOfView: Dayjs,
  endOfView: Dayjs,
  now: Dayjs,
  focusedDay?: Dayjs | null,
): Dayjs => {
  if (focusedDay && dayIsInView(focusedDay, startOfView, endOfView)) {
    return focusedDay.startOf("day");
  }

  return dayIsInView(now, startOfView, endOfView)
    ? now.startOf("day")
    : startOfView.startOf("day");
};

/** A parked click, then a single jump-highlighted column. */
export const quickTimeFocusedColumnDay = (
  pointerDateKey: string | null,
  activeDayKeys: readonly string[],
): Dayjs | null => {
  const dateKey =
    pointerDateKey ??
    (activeDayKeys.length === 1 ? activeDayKeys[0] : undefined);
  return dateKey
    ? dayjs(dateKey).tz(getEffectiveTimeZone(), true).startOf("day")
    : null;
};

export const quickTimeDayFromEventStart = (
  startDate: string | undefined,
): Dayjs | null =>
  startDate ? dayjs(startDate).tz(getEffectiveTimeZone()) : null;

export type QuickTimeBusyInterval = {
  startMs: number;
  endMs: number;
};

/** Timed cards that can overlap a placeholder; all-day events live in another row. */
export const timedEventsToBusyIntervals = (
  events: readonly { startDate?: string; endDate?: string }[],
): QuickTimeBusyInterval[] =>
  events.flatMap((event) =>
    event.startDate && event.endDate
      ? [
          {
            startMs: dayjs(event.startDate).valueOf(),
            endMs: dayjs(event.endDate).valueOf(),
          },
        ]
      : [],
  );

export type QuickTimeSlot = {
  /** Offset-formatted, so getBusyPeriodPosition can place it like any segment. */
  start: string;
  end: string;
  /** Digits the chip advertises, and that create this slot when typed. */
  sequence: string;
};

/**
 * One placeholder per open hour of `targetDay` except midnight, which has no
 * useful shortcut: hours already covered by an event are dropped so chips
 * never pile onto a card.
 */
export function buildQuickTimeSlots({
  busy,
  targetDay,
}: {
  busy: readonly QuickTimeBusyInterval[];
  targetDay: Dayjs;
}): QuickTimeSlot[] {
  const timeZone = getEffectiveTimeZone();
  const slots: QuickTimeSlot[] = [];

  for (let hour = 1; hour < 24; hour += 1) {
    const sequence = quickTimeSequenceForHour(hour);
    if (!sequence) continue;

    const start = atCivilTime(targetDay, timeZone, hour);
    const end = start.add(1, "hour");
    const startMs = start.valueOf();
    const endMs = end.valueOf();
    const isTaken = busy.some(
      (period) => period.startMs < endMs && period.endMs > startMs,
    );
    if (isTaken) continue;

    slots.push({ start: start.format(), end: end.format(), sequence });
  }

  return slots;
}
