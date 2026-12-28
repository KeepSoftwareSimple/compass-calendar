/**
 * The campaign tag on every "Make your own free booking page" link Compass
 * emits: the footer on a guest booking page, and the line appended to a
 * booking's calendar invitation.
 *
 * It has one owner because the calendar reads it as well as writes it. The
 * event form hides these links from an event's link list (they advertise
 * Compass, they are not the meeting's links), and it recognizes them by this
 * tag. A rename here that the reader did not follow would put the ad link
 * back in the event form with every test still green, so both sides derive
 * from this constant and `isBookingAttributionUrl` below.
 */
export const BOOKING_ATTRIBUTION_CAMPAIGN = "booked_with";

const ATTRIBUTION_URL_PATTERN = new RegExp(
  `/meet/?\\?(?:[^#]*&)?utm_campaign=${BOOKING_ATTRIBUTION_CAMPAIGN}(?:[&#]|$)`,
  "i",
);

/** Whether a URL is one of Compass's own booking-attribution links. */
export const isBookingAttributionUrl = (href: string): boolean =>
  ATTRIBUTION_URL_PATTERN.test(href);
