import { type DirectTrackProductEvent, track } from "@web/auth/posthog/track";
import {
  hasSeenShortcutShowcase,
  markShowcaseInProgress,
} from "@web/components/ShortcutShowcase/showcase.storage";
import {
  hasSeenWelcome,
  markWelcomeSeen,
} from "@web/components/WelcomeModal/welcome.modal.util";

/**
 * Every landing page that hands the visitor off to the calendar, mapped to the
 * activation event its arrivals are counted under.
 *
 * This map owns the source list: the source union is its keys, so a new
 * landing page cannot join the handoff without naming the event it reports.
 * Keep the `from` value in the page's `/week` links equal to its key here.
 */
const LANDING_CALENDAR_OPEN_EVENTS = {
  homepage: "homepage_calendar_opened",
  bujo: "bujo_calendar_opened",
  calendar_product: "calendar_product_guest_opened",
} satisfies Record<string, DirectTrackProductEvent>;

export type LandingCalendarOpenSource =
  keyof typeof LANDING_CALENDAR_OPEN_EVENTS;

export const LANDING_CALENDAR_OPEN_SOURCES = Object.keys(
  LANDING_CALENDAR_OPEN_EVENTS,
) as LandingCalendarOpenSource[];

const landingCalendarOpenSourceSet = new Set<string>(
  LANDING_CALENDAR_OPEN_SOURCES,
);

export function isLandingCalendarOpenSource(
  from: string | null,
): from is LandingCalendarOpenSource {
  return from !== null && landingCalendarOpenSourceSet.has(from);
}

export function readLandingCalendarOpenSource(
  pathname: string,
  search: URLSearchParams,
): LandingCalendarOpenSource | null {
  if (pathname !== "/week") return null;
  const from = search.get("from");
  return isLandingCalendarOpenSource(from) ? from : null;
}

export function applyLandingCalendarOpenHandoff(
  pathname: string,
  search: URLSearchParams,
): void {
  const source = readLandingCalendarOpenSource(pathname, search);
  if (!source) return;

  if (!hasSeenWelcome()) {
    // Static landing pages replace the welcome modal, not first-time practice.
    // Let RootShell open the queued game using its auth and mobile gates.
    if (!hasSeenShortcutShowcase()) markShowcaseInProgress();
    markWelcomeSeen(source);
  }

  track(LANDING_CALENDAR_OPEN_EVENTS[source]);
}
