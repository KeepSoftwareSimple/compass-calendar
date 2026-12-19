/**
 * Guest booking URLs are served by apps/booking-web (or Caddy in staging).
 * calendar-web static servers use this guard so they never SPA-fallback /meet.
 */
export function isGuestMeetStaticPath(pathname: string): boolean {
  const path = pathname.split("?")[0]?.replace(/\/+$/, "") || "/";
  return (
    path === "/meet" ||
    path === "/book" ||
    path.startsWith("/meet/") ||
    path.startsWith("/book/")
  );
}

/** Bare `/meet` marketing landing (not a host slug or guest booking flow). */
export function isBareMeetLandingPath(pathname: string): boolean {
  const path = pathname.split("?")[0]?.replace(/\/+$/, "") || "/";
  return path === "/meet";
}

/** Second path segments under `/meet` that are guest action pages, not slugs. */
const GUEST_ACTION_SEGMENTS = new Set(["cancel", "reschedule", "confirmed"]);

/**
 * Guest booking pages a host may embed on their own site in an iframe:
 * the host's page (`/meet/<slug>`) and the confirmation a guest lands on
 * after booking (`/meet/confirmed/<id>`). The `/meet` landing and the
 * cancel and reschedule pages (opened from email, or in a new tab from an
 * embed) keep refusing to be framed.
 */
export function isFrameableGuestBookingPath(pathname: string): boolean {
  const path = pathname.split("?")[0]?.replace(/\/+$/, "") || "/";
  const segments = path.split("/").slice(1);
  if (segments[0] !== "meet" || segments.some((segment) => !segment)) {
    return false;
  }
  if (segments.length === 2) {
    return !GUEST_ACTION_SEGMENTS.has(segments[1] ?? "");
  }
  return segments.length === 3 && segments[1] === "confirmed";
}

/** Lets any site frame the page: replaces `X-Frame-Options: SAMEORIGIN`. */
export const FRAMEABLE_PAGE_CSP = "frame-ancestors *";
