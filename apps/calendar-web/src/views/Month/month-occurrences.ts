import dayjs, { type Dayjs } from "@core/util/date/dayjs";
import { type GridEvent } from "@web/common/types/web.event.types";
import { inEffectiveTimeZone } from "@web/timezone/in-time-zone";

const DAY_FORMAT = "YYYY-MM-DD";
const MINUTES_PER_DAY = 1440;
const wallMinute = (time: Dayjs) =>
  time.hour() * 60 +
  time.minute() +
  time.second() / 60 +
  time.millisecond() / 60_000;

export interface MonthOccurrence {
  id: string;
  event: GridEvent;
  startMinute: number;
  endMinute: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

/**
 * Puts an open edit at its draft dates, so Month moves the event while the
 * side panel changes it. Saved fields the draft does not carry are kept.
 */
export function withEditedEvent(
  events: readonly GridEvent[],
  edited: GridEvent,
): GridEvent[] {
  const index = events.findIndex(({ _id }) => _id === edited._id);
  if (index === -1) return [...events, edited];
  const next = [...events];
  next[index] = { ...events[index], ...edited };
  return next;
}

/** All-day membership uses date keys; timed membership uses local wall times. */
export function monthOccurrences(
  dates: readonly string[],
  events: readonly GridEvent[],
  timeZone: string,
  hiddenIds: ReadonlySet<string>,
): ReadonlyMap<string, readonly MonthOccurrence[]> {
  const byDate = new Map<string, MonthOccurrence[]>();
  for (const event of events) {
    if (!event._id || !event.startDate || !event.endDate) continue;
    const id = event._id;
    if (hiddenIds.has(id)) continue;
    const start = event.isAllDay
      ? null
      : inEffectiveTimeZone(event.startDate, timeZone);
    const end = event.isAllDay
      ? null
      : inEffectiveTimeZone(event.endDate, timeZone);
    // Compare instants: zoned Dayjs ordering can collapse the repeated hour.
    if (
      start &&
      end &&
      (!start.isValid() || !end.isValid() || end.valueOf() <= start.valueOf())
    )
      continue;
    const firstKey = start?.format(DAY_FORMAT) ?? event.startDate.slice(0, 10);
    const endKey = end?.format(DAY_FORMAT) ?? event.endDate.slice(0, 10);
    const endWallMinute = end ? wallMinute(end) : 0;
    // A zero-length all-day row is treated as one day, matching Week.
    const includesEndKey = endWallMinute > 0 || (!end && firstKey === endKey);

    for (const date of dates) {
      if (
        date < firstKey ||
        date > endKey ||
        (date === endKey && !includesEndKey)
      )
        continue;
      const startMinute = date === firstKey && start ? wallMinute(start) : 0;
      const endMinute =
        date === endKey && end ? endWallMinute : MINUTES_PER_DAY;
      // A short event inside a repeated fall-back hour can end at an
      // earlier displayed wall time; keep a visible marker at its start.
      const item = {
        id,
        event,
        startMinute,
        endMinute: Math.min(
          MINUTES_PER_DAY,
          Math.max(startMinute + 1, endMinute),
        ),
        continuesBefore: date !== firstKey,
        continuesAfter:
          endKey > date &&
          (includesEndKey ||
            dayjs.utc(date).add(1, "day").format(DAY_FORMAT) !== endKey),
      };
      const list = byDate.get(date);
      if (list) list.push(item);
      else byDate.set(date, [item]);
    }
  }

  for (const list of byDate.values()) {
    list.sort((a, b) => {
      const allDayOrder =
        Number(Boolean(b.event.isAllDay)) - Number(Boolean(a.event.isAllDay));
      if (allDayOrder) return allDayOrder;
      // The agenda should follow instants when identical wall-clock
      // labels describe two passes through the fall-back hour.
      const chronologicalOrder = a.event.isAllDay
        ? 0
        : Date.parse(a.event.startDate ?? "") -
          Date.parse(b.event.startDate ?? "");
      return chronologicalOrder || a.id.localeCompare(b.id);
    });
  }

  return byDate;
}
