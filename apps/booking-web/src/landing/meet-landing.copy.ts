import { BILLING_PLAN } from "@core/constants/billing.constants";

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
  "One free booking link for your business. Share it with clients, let them pick a time, and get the meeting on your calendar.";

/** What a host gets. Only list features that ship (docs/features/booking.md). */
export const MEET_LANDING_BENEFITS = [
  "Guests book in their own time zone, no account needed",
  "Only free times show, checked against your calendar",
  "Choose a meeting length from 15 to 90 minutes",
  "Buffers between meetings and a daily meeting limit",
  "A video link, or a place or phone number you set",
  "Guests can cancel or reschedule, and you get an email",
  "Automatic reminders for you and your guests, with links to reschedule or cancel",
] as const;

export const MEET_LANDING_CTA_LABEL = "Create a free booking link";

const monthlyPrice = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: BILLING_PLAN.DISPLAY_PRICE.currency.toUpperCase(),
}).format(BILLING_PLAN.DISPLAY_PRICE.amount / 100);

export const MEET_FREE_SUMMARY =
  "One link, unlimited bookings. No card or trial clock.";
export const MEET_LANDING_BOTTOM_CTA_LABEL = "Set up my free booking link";
export const MEET_PAID_SUMMARY = `Need separate links for intro calls and client check-ins? The paid Compass Calendar plan includes up to three meeting types and lets you remove Compass branding from invites for ${monthlyPrice}/month. Calendly Standard is $12 per seat per month, billed monthly.`;
export const MEET_COMPARISON_ROWS = [
  ["Price", "$0", "$0"],
  ["Active meeting types", "1 one-on-one type", "1 event type"],
  ["Bookings", "Unlimited", "Unlimited"],
  ["Availability and conflict checks", "Yes", "Yes"],
  ["Guests can reschedule or cancel", "Yes", "Yes"],
  ["Automatic email reminders", "Included for host and guest", "Not included"],
] as const;

export const MEET_CALENDLY_MONTHLY_SOURCE_URL =
  "https://community.calendly.com/how-do-i-40/how-does-calendly-work-84";

export const MEET_CALENDLY_PRICING_URL = "https://calendly.com/pricing";

export const MEET_LANDING_META_DESCRIPTION =
  "Create a free scheduling link with unlimited bookings and automatic reminders. No credit card. A simple Calendly alternative from Compass Calendar.";
