import { DateOnlySchema, DateTimeSchema } from "@core/types/domain-primitives";
import { type EventSchedule } from "@core/types/event.contracts";
import dayjs from "@core/util/date/dayjs";

/**
 * The schedule one occurrence of a series has: the base schedule moved to the
 * occurrence's start instant, keeping its length and (for timed events) its
 * zone.
 *
 * One owner for both engines that need the rule. Sync materializes exceptions
 * and projects the rolling horizon with it; the web local repository starts a
 * thisAndFollowing remainder series with it. They each had their own copy, so
 * a correction to the rule reached only one mode.
 *
 * All-day lengths are counted in UTC mode on purpose. Two `YYYY-MM-DD` values
 * are calendar dates, so their distance must not depend on the host's zone:
 * parsed as local midnights, dayjs applies the pair's UTC-offset delta and a
 * span across a DST boundary loses a day.
 */
export function occurrenceScheduleAt(
  base: EventSchedule,
  occurrenceStart: Date | string,
): EventSchedule {
  if (base.kind === "allDay") {
    const start = dayjs(occurrenceStart).utc();
    const days = dayjs.utc(base.end).diff(dayjs.utc(base.start), "day");
    return {
      kind: "allDay",
      start: DateOnlySchema.parse(start.format("YYYY-MM-DD")),
      end: DateOnlySchema.parse(start.add(days, "day").format("YYYY-MM-DD")),
    };
  }

  const start = dayjs(occurrenceStart).tz(base.timeZone);
  const durationMs = dayjs(base.end).diff(base.start);
  return {
    kind: "timed",
    start: DateTimeSchema.parse(start.format()),
    end: DateTimeSchema.parse(start.add(durationMs, "millisecond").format()),
    timeZone: base.timeZone,
  };
}
