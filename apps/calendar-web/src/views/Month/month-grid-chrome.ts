import { type Calendar } from "@core/types/calendar.contracts";
import { type CalendarId } from "@core/types/domain-primitives";
import { resolveCalendarCardIdentity } from "@web/calendars/useCalendarLookup";
import { getEventPalette } from "@web/common/styles/theme.util";
import { type GridEvent } from "@web/common/types/web.event.types";
import { EMPTY_HIDDEN_EVENT_IDS } from "@web/events/hidden/hidden-event-id";
import { eventCardFill } from "@web/grid/components/calendar-accent.util";
import { resolveGridEventCardChrome } from "@web/grid/grid-event-card-chrome";

/** Fill color for month grid dots and all-day bars (matches week event cards). */
export function monthEventChromeFill(
  lookup: ReadonlyMap<CalendarId, Calendar>,
  event: GridEvent,
): string {
  const chrome = resolveGridEventCardChrome(
    lookup,
    event,
    EMPTY_HIDDEN_EVENT_IDS,
  );
  const calendar = event.isBusy ? null : chrome.calendarIdentity;
  const { base: baseColor } = getEventPalette(event.color, event.colorHex);
  const cardFill = eventCardFill(
    calendar,
    baseColor,
    (fill) => fill,
    (fill) => fill,
  );
  return cardFill.bgColor;
}

export function monthEventChromeImage(
  lookup: ReadonlyMap<CalendarId, Calendar>,
  event: GridEvent,
): string | undefined {
  const calendar = event.isBusy
    ? null
    : resolveCalendarCardIdentity(lookup, event);
  const { base: baseColor } = getEventPalette(event.color, event.colorHex);
  return eventCardFill(
    calendar,
    baseColor,
    (fill) => fill,
    (fill) => fill,
  ).imageVars?.["--event-bg-image"];
}
