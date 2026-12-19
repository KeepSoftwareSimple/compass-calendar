import { PublicBookingApi } from "@booking-web/api/public-booking.api";
import { getPublicBookingMonthWindow } from "@booking-web/booking/public-booking.format";
import { rememberOneTimeToken } from "@booking-web/booking/public-booking-one-time-link";
import { validatePublicBookingSearch } from "@booking-web/booking/public-booking-search";
import { resolvePublicBookingSelectionKeys } from "@booking-web/booking/public-booking-selection-keys";
import { getBrowserTimeZone } from "@web/timezone/browser-timezone";

/**
 * Same horizon the page's first slots request uses before page meta says the
 * host's real one (see `usePublicBookingSlotsQuery`), so the URLs match.
 */
const FIRST_MONTH_HORIZON_DAYS = 60;

/** `/meet/:username` and the legacy `/book/:username` it redirects from. */
const HOST_PAGE_PATH = /^\/(?:meet|book)\/([^/]+)\/?$/;

/** Cancel, reschedule, and confirmation pages are two segments deep. */
const hostPageSlug = (pathname: string): string | null => {
  const match = HOST_PAGE_PATH.exec(pathname);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
};

/** TanStack Router's default search parser: JSON values, else the raw string. */
const parseRouterSearch = (search: string): Record<string, unknown> => {
  const parsed: Record<string, unknown> = {};
  for (const [key, value] of new URLSearchParams(search)) {
    try {
      parsed[key] = JSON.parse(value);
    } catch {
      parsed[key] = value;
    }
  }
  return parsed;
};

/**
 * Start a host page's page meta and first month of open times as soon as the
 * entry script runs, instead of after React, the router, and the page chunk
 * have loaded. `publicBookingHttp.get` hands these responses to the page's
 * first requests for the same URLs. Anything that does not match (a guest who
 * changes month before boot ends) is a wasted request, never a wrong answer.
 */
export function prefetchPublicBookingRoute(location: {
  pathname: string;
  search: string;
}): void {
  const slug = hostPageSlug(location.pathname);
  if (!slug) return;

  const search = validatePublicBookingSearch(
    parseRouterSearch(location.search),
  );
  rememberOneTimeToken(slug, search.once);
  PublicBookingApi.prefetchPage(slug);

  const { guestTimeZone, monthKey } = resolvePublicBookingSelectionKeys(
    search,
    getBrowserTimeZone(),
  );
  const monthWindow = getPublicBookingMonthWindow(
    monthKey,
    guestTimeZone,
    FIRST_MONTH_HORIZON_DAYS,
  );
  if (!monthWindow) return;
  try {
    PublicBookingApi.prefetchSlots(
      slug,
      search.type
        ? { ...monthWindow, meetingTypeId: search.type }
        : monthWindow,
    );
  } catch {
    // A malformed `?type=` fails the query schema; the page reports it.
  }
}
