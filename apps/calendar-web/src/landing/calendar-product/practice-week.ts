/**
 * The /calendar page's practice week: a tiny model of drafting an event from
 * the keyboard. Pure functions, so the page script stays a thin DOM layer.
 */

export const PRACTICE_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
/** The grid runs 9 AM to 5 PM, counted in 15-minute steps from 9 AM. */
export const PRACTICE_FIRST_HOUR = 9;
export const PRACTICE_HOURS = 8;
export const DRAFT_QUARTERS = 4;
const LAST_START = PRACTICE_HOURS * 4 - DRAFT_QUARTERS;

export type PracticeDraft = { day: number; start: number };

export type ParsedTime =
  | { ok: true; start: number }
  | { ok: false; reason: "unreadable" | "outside" };

/**
 * Reads what people type in Compass: 11a, 11am, 1130, 11:30, 2:30p, 14:00.
 * A bare 1 to 7 means the afternoon, as on a working day. Minutes snap to the
 * nearest 15. Returns quarters after 9 AM.
 */
export function parsePracticeTime(input: string): ParsedTime {
  const match = /^(\d{1,2})(?::?(\d{2}))?\s*([ap])?\.?m?\.?$/i.exec(
    input.trim(),
  );
  if (!match) return { ok: false, reason: "unreadable" };
  let hour = Number(match[1]);
  const minute = match[2] === undefined ? 0 : Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (minute > 59) return { ok: false, reason: "unreadable" };
  if (meridiem) {
    if (hour < 1 || hour > 12) return { ok: false, reason: "unreadable" };
    if (meridiem === "p" && hour !== 12) hour += 12;
    if (meridiem === "a" && hour === 12) hour = 0;
  } else if (hour > 23) {
    return { ok: false, reason: "unreadable" };
  } else if (hour >= 1 && hour <= 7) {
    hour += 12;
  }
  const quarters = Math.round(
    ((hour - PRACTICE_FIRST_HOUR) * 60 + minute) / 15,
  );
  if (quarters < 0 || quarters > LAST_START) {
    return { ok: false, reason: "outside" };
  }
  return { ok: true, start: quarters };
}

/** Shift + Up/Down nudges by 15 minutes, Shift + Left/Right by a day. */
export function moveDraft(
  draft: PracticeDraft,
  key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight",
): PracticeDraft {
  const clamp = (value: number, max: number) =>
    Math.min(Math.max(value, 0), max);
  switch (key) {
    case "ArrowUp":
      return { ...draft, start: clamp(draft.start - 1, LAST_START) };
    case "ArrowDown":
      return { ...draft, start: clamp(draft.start + 1, LAST_START) };
    case "ArrowLeft":
      return { ...draft, day: clamp(draft.day - 1, PRACTICE_DAYS.length - 1) };
    case "ArrowRight":
      return { ...draft, day: clamp(draft.day + 1, PRACTICE_DAYS.length - 1) };
  }
}

/** "Wed 11:15 AM" */
export function describeDraft({ day, start }: PracticeDraft): string {
  const minutes = PRACTICE_FIRST_HOUR * 60 + start * 15;
  const hour24 = Math.floor(minutes / 60);
  const hour = hour24 % 12 || 12;
  const minute = String(minutes % 60).padStart(2, "0");
  return `${PRACTICE_DAYS[day]} ${hour}:${minute} ${hour24 < 12 ? "AM" : "PM"}`;
}
