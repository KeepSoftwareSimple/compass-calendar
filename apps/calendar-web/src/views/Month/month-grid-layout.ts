import { type GridEvent } from "@web/common/types/web.event.types";

/** One occurrence clipped to a visible local day, already permission-filtered. */
export interface MonthGridOccurrence {
  id: string;
  event: GridEvent;
  startMinute: number;
  endMinute: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

export const MONTH_EVENT_TARGET_SIZE = 24;

export function compareMonthOccurrences(
  a: MonthGridOccurrence,
  b: MonthGridOccurrence,
) {
  return a.startMinute - b.startMinute || a.id.localeCompare(b.id);
}

type MonthDayLayout = {
  allDay: { item: MonthGridOccurrence; lane: number }[];
  timed: MonthGridOccurrence[];
};

const EMPTY_DAY: MonthDayLayout = { allDay: [], timed: [] };

export function packMonthWeek(
  days: readonly string[],
  occurrences: ReadonlyMap<string, readonly MonthGridOccurrence[]>,
  previousLanes: ReadonlyMap<string, number>,
  draftId: string | null = null,
) {
  const layoutByDay = new Map<string, MonthDayLayout>();
  const spans = new Map<string, { from: number; through: number }>();
  days.forEach((day, column) => {
    const items = Array.from(
      new Map(
        (occurrences.get(day) ?? []).map((item) => [item.id, item]),
      ).values(),
    );
    layoutByDay.set(day, {
      allDay: [],
      timed: items
        .filter(({ event }) => !event.isAllDay)
        .sort(compareMonthOccurrences),
    });
    items.forEach((item) => {
      if (!item.event.isAllDay) return;
      const existing = spans.get(item.id);
      if (existing) existing.through = column;
      else spans.set(item.id, { from: column, through: column });
    });
  });

  const usedThrough = new Map<number, number>();
  const lanes = new Map<string, number>();
  const bySpan = [...spans].sort(
    // An unsaved draft takes the top lane so it is never folded away.
    ([idA, a], [idB, b]) =>
      Number(idB === draftId) - Number(idA === draftId) ||
      a.from - b.from ||
      Number(!previousLanes.has(idA)) - Number(!previousLanes.has(idB)) ||
      b.through - a.through ||
      idA.localeCompare(idB),
  );
  for (const [id, span] of bySpan) {
    const available = (lane: number) =>
      (usedThrough.get(lane) ?? -1) < span.from;
    const preferred = previousLanes.get(id);
    let lane = preferred !== undefined && available(preferred) ? preferred : 0;
    while (!available(lane)) lane++;
    usedThrough.set(lane, span.through);
    lanes.set(id, lane);
  }

  days.forEach((day) => {
    const layout = layoutByDay.get(day);
    if (!layout) return;
    for (const item of occurrences.get(day) ?? []) {
      const lane = lanes.get(item.id);
      if (
        item.event.isAllDay &&
        lane !== undefined &&
        !layout.allDay.some(({ lane: used }) => used === lane)
      ) {
        layout.allDay.push({ item, lane });
      }
    }
    layout.allDay.sort((a, b) => a.lane - b.lane);
  });
  return { layoutByDay, lanes };
}

export function layoutMonthWeeks(
  weeks: readonly (readonly string[])[],
  occurrences: ReadonlyMap<string, readonly MonthGridOccurrence[]>,
  draftId: string | null = null,
) {
  let lanes: ReadonlyMap<string, number> = new Map();
  return weeks.map((days) => {
    const week = packMonthWeek(days, occurrences, lanes, draftId);
    lanes = week.lanes;
    return week.layoutByDay;
  });
}

export function visibleMonthDay(
  day: MonthDayLayout = EMPTY_DAY,
  capacity: number,
  draftId: string | null = null,
) {
  const fit = (limit: number) => {
    const allDay = day.allDay.filter(({ lane }) => lane < limit);
    const used = (allDay.at(-1)?.lane ?? -1) + 1;
    return {
      allDay,
      used,
      timed: day.timed.slice(0, Math.max(0, limit - used)),
    };
  };
  const count = day.allDay.length + day.timed.length;
  const full = fit(capacity);
  const fitted =
    full.allDay.length + full.timed.length === count
      ? full
      : fit(Math.max(0, capacity - 1));
  // A timed draft past the fold takes the last visible row, so it stays in
  // view while it is edited. It still sorts after the rows above it.
  const draft = day.timed.find(({ id }) => id === draftId);
  const visible =
    draft && fitted.timed.length > 0 && !fitted.timed.includes(draft)
      ? { ...fitted, timed: [...fitted.timed.slice(0, -1), draft] }
      : fitted;
  return {
    ...visible,
    count,
    overflow: count - visible.allDay.length - visible.timed.length,
  };
}
