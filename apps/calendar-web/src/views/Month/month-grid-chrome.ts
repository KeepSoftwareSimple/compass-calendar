import { type Calendar } from "@core/types/calendar.contracts";
import { type CalendarId } from "@core/types/domain-primitives";
import { resolveCalendarCardIdentity } from "@web/calendars/useCalendarLookup";
import { getEventPalette } from "@web/common/styles/theme.util";
import { type GridEvent } from "@web/common/types/web.event.types";
import {
  type EventCardFill,
  eventCardFill,
} from "@web/grid/components/calendar-accent.util";
import { pastEventFill } from "@web/grid/components/grid-event-card-shell";

/**
 * Fill for month grid dots and all-day bars, the same as the week's event
 * cards: full color, dimmed by the week's own past-event rule when isInPast.
 */
export function monthEventCardFill(
  lookup: ReadonlyMap<CalendarId, Calendar>,
  event: GridEvent,
  isInPast = false,
): EventCardFill {
  const calendar = event.isBusy
    ? null
    : resolveCalendarCardIdentity(lookup, event);
  const { base: baseColor } = getEventPalette(event.color, event.colorHex);
  const adjust = (fill: string) => (isInPast ? pastEventFill(fill) : fill);
  return eventCardFill(calendar, baseColor, adjust, adjust);
}
