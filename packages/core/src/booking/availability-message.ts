import { z } from "zod/v4";
import dayjs from "@core/util/date/dayjs";

/**
 * A span of time the host offers when sharing availability. Half-open
 * [start, end) on the UTC instant axis, sent as ISO strings with an offset.
 */
export const OfferedWindowSchema = z
  .strictObject({
    start: z.iso.datetime({ offset: true }),
    end: z.iso.datetime({ offset: true }),
  })
  .refine((window) => Date.parse(window.end) > Date.parse(window.start), {
    message: "A window must end after it starts",
  });
export type OfferedWindow = z.infer<typeof OfferedWindowSchema>;

/** Most windows one share can carry; plenty for a message someone reads. */
export const MAX_OFFERED_WINDOWS = 20;

export const OfferedWindowsSchema = z
  .array(OfferedWindowSchema)
  .min(1)
  .max(MAX_OFFERED_WINDOWS);

/** Sorts windows and merges any that overlap or touch. */
export const mergeOfferedWindows = (
  windows: readonly OfferedWindow[],
): OfferedWindow[] => {
  const sorted = [...windows]
    .map((window) => ({
      start: Date.parse(window.start),
      end: Date.parse(window.end),
    }))
    .filter((window) => window.end > window.start)
    .sort((left, right) => left.start - right.start || left.end - right.end);

  const merged: { start: number; end: number }[] = [];
  for (const current of sorted) {
    const last = merged[merged.length - 1];
    if (last && current.start <= last.end) {
      last.end = Math.max(last.end, current.end);
    } else {
      merged.push({ ...current });
    }
  }

  return merged.map((window) => ({
    start: new Date(window.start).toISOString(),
    end: new Date(window.end).toISOString(),
  }));
};

const timeZoneAbbreviation = (timeZone: string, at: Date): string => {
  const part = (style: "short" | "shortOffset") =>
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: style })
      .formatToParts(at)
      .find((piece) => piece.type === "timeZoneName")?.value;
  const short = part("short");
  if (short && !short.includes("/")) return short;
  return part("shortOffset") ?? timeZone;
};

const clock = (time: dayjs.Dayjs) => time.format("h:mm");
const meridiem = (time: dayjs.Dayjs) => time.format("A");

/**
 * "10:00 to 11:30 AM", or "9:00 AM to 12:00 PM" across noon. An end at the
 * next midnight reads as "12:00 AM".
 */
const formatRange = (start: dayjs.Dayjs, end: dayjs.Dayjs): string =>
  meridiem(start) === meridiem(end)
    ? `${clock(start)} to ${clock(end)} ${meridiem(end)}`
    : `${clock(start)} ${meridiem(start)} to ${clock(end)} ${meridiem(end)}`;

interface DaySpan {
  dayKey: string;
  start: dayjs.Dayjs;
  end: dayjs.Dayjs;
}

/** One span per local day a window touches, so a late window can't blur two days. */
const splitByLocalDay = (
  windows: readonly OfferedWindow[],
  timeZone: string,
): DaySpan[] => {
  const spans: DaySpan[] = [];
  for (const window of windows) {
    let cursor = dayjs(window.start).tz(timeZone);
    const end = dayjs(window.end).tz(timeZone);
    while (cursor.isBefore(end)) {
      const nextMidnight = cursor.add(1, "day").startOf("day");
      const spanEnd = end.isBefore(nextMidnight) ? end : nextMidnight;
      spans.push({
        dayKey: cursor.format("YYYY-MM-DD"),
        start: cursor,
        end: spanEnd,
      });
      cursor = spanEnd;
    }
  }
  return spans;
};

export interface AvailabilityMessageInput {
  windows: readonly OfferedWindow[];
  /** The zone the host reads their calendar in. */
  timeZone: string;
  /** Another zone to show beside each line, such as the guest's. */
  secondTimeZone?: string | null;
  /** A link that books one of the offered times. */
  bookingUrl?: string | null;
}

/**
 * Plain text that pastes the same into mail, Slack or a text message: one
 * line per day, days in order, then the booking link when there is one.
 */
export const formatAvailabilityMessage = ({
  windows,
  timeZone,
  secondTimeZone = null,
  bookingUrl = null,
}: AvailabilityMessageInput): string => {
  const merged = mergeOfferedWindows(windows);
  if (merged.length === 0) return "";

  const firstStart = new Date(merged[0]?.start ?? Date.now());
  const zoneLabel = timeZoneAbbreviation(timeZone, firstStart);
  const otherZone =
    secondTimeZone && secondTimeZone !== timeZone ? secondTimeZone : null;

  const lines = new Map<string, string[]>();
  const dayLabels = new Map<string, string>();
  for (const span of splitByLocalDay(merged, timeZone)) {
    let text = formatRange(span.start, span.end);
    if (otherZone) {
      const otherStart = span.start.tz(otherZone);
      const otherEnd = span.end.tz(otherZone);
      text += ` ${zoneLabel} (${formatRange(otherStart, otherEnd)} ${timeZoneAbbreviation(otherZone, otherStart.toDate())})`;
    }
    const existing = lines.get(span.dayKey) ?? [];
    existing.push(text);
    lines.set(span.dayKey, existing);
    dayLabels.set(span.dayKey, span.start.format("ddd, MMM D"));
  }

  const dayLines = [...lines.entries()].map(
    ([dayKey, ranges]) => `${dayLabels.get(dayKey)}: ${ranges.join(", ")}`,
  );

  const parts = [
    `Here are a few times that work for me (${zoneLabel}):`,
    dayLines.join("\n"),
  ];
  if (bookingUrl) {
    parts.push(`Pick one here and it's booked: ${bookingUrl}`);
  }
  return parts.join("\n\n");
};
