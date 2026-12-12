/** Canonical URL for the bare `/meet` landing page (SEO and Open Graph). */
export const MEET_LANDING_CANONICAL_URL =
  "https://www.compasscalendar.com/meet";

/** Browser tab title segment (brand suffix added by useBookingDocumentTitle). */
export const MEET_LANDING_DOCUMENT_TITLE =
  "Simple booking page and Calendly alternative";

/** Full HTML document title for static shell and crawlers. */
export const MEET_LANDING_HTML_TITLE = `${MEET_LANDING_DOCUMENT_TITLE} | Compass Calendar`;

export const MEET_LANDING_HEADLINE = "Let people book time with you";

export const MEET_LANDING_SUPPORTING =
  "A simple Calendly alternative. Share one link, guests pick an open time, and the meeting lands on your calendar.";

/** What a host gets. Only list features that ship (docs/features/booking.md). */
export const MEET_LANDING_BENEFITS = [
  "Guests book in their own time zone, no account needed",
  "Only free times show, checked against your calendar",
  "Up to three meeting lengths, from 15 to 90 minutes",
  "Buffers between meetings and a daily meeting limit",
  "A video link, or a place or phone number you set",
  "Guests can cancel or reschedule, and you get an email",
  "Optional reminder and thank-you emails to guests",
  "One-time links for a single booking",
] as const;

export const MEET_LANDING_CTA_LABEL = "Set up your meeting page";

export const MEET_LANDING_META_DESCRIPTION =
  "Create a meeting scheduling link guests can book without an account. A simple Calendly alternative from Compass Calendar.";
