import { formatTimeZoneAbbreviation } from "@core/timezone/format-timezone-abbreviation";
import { getTimesLabel } from "@web/common/utils/datetime/web.date.util";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";

/**
 * "3:30 - 7:30 PM MST" when the event's zone differs from the calendar's.
 * Uses the zone abbreviation (or a GMT offset where none exists) instead of
 * a city name, which people read as the event's location.
 */
export function eventFormScheduleTimeZoneHintText(
  eventTimeZone: string,
  start: Date,
  end: Date,
  displayTimeZone: string = getEffectiveTimeZone(),
): string | null {
  if (eventTimeZone === displayTimeZone) return null;
  const range = getTimesLabel(
    start.toISOString(),
    end.toISOString(),
    eventTimeZone,
  );
  return `${range} ${formatTimeZoneAbbreviation(eventTimeZone, start)}`;
}
