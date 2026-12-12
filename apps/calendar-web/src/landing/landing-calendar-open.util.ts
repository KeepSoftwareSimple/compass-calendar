import { track } from "@web/auth/posthog/track";
import {
  hasSeenShortcutShowcase,
  markShowcaseInProgress,
} from "@web/components/ShortcutShowcase/showcase.storage";
import {
  hasSeenWelcome,
  markWelcomeSeen,
} from "@web/components/WelcomeModal/welcome.modal.util";

export const LANDING_CALENDAR_OPEN_SOURCES = ["homepage", "bujo"] as const;
export type LandingCalendarOpenSource =
  (typeof LANDING_CALENDAR_OPEN_SOURCES)[number];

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

  track(
    source === "homepage" ? "homepage_calendar_opened" : "bujo_calendar_opened",
  );
}
