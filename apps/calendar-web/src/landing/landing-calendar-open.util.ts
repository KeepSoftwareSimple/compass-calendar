import { type DirectTrackProductEvent, track } from "@web/auth/posthog/track";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { sessionBrowserStore } from "@web/common/storage/browser-key-value.store";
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

/** Keeps app-entry attribution through auth without retaining arbitrary UTMs. */
export function takeSignupLandingSource(): LandingCalendarOpenSource | null {
  const key = STORAGE_KEYS.CALENDAR_ONBOARDING_SOURCE;
  const source = sessionBrowserStore.get(key);
  sessionBrowserStore.remove(key);
  return isLandingCalendarOpenSource(source) ? source : null;
}

export function applyLandingCalendarOpenHandoff(
  pathname: string,
  search: URLSearchParams,
): void {
  const source = readLandingCalendarOpenSource(pathname, search);
  // The pricing CTA can hand off directly to account creation, bypassing Week.
  if (
    pathname === "/" &&
    search.get("auth") === "signup" &&
    search.get("utm_campaign") === "homepage_plan"
  ) {
    sessionBrowserStore.set(
      STORAGE_KEYS.CALENDAR_ONBOARDING_SOURCE,
      "homepage",
    );
  }
  if (!source) return;
  sessionBrowserStore.set(STORAGE_KEYS.CALENDAR_ONBOARDING_SOURCE, source);

  if (!hasSeenWelcome()) {
    // Landing CTAs open the actual guest calendar; practice is opt-in.
    markWelcomeSeen(source);
  }

  track(LANDING_CALENDAR_OPEN_EVENTS[source]);
}
