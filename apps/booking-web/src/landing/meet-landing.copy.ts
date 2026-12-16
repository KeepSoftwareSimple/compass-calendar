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
  "A simpler Calendly alternative for independent businesses. Share a link, let clients choose a time, and manage the meeting in Compass Calendar.";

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

export const MEET_LANDING_CTA_LABEL = "Try Meet free for 7 days";

const monthlyPrice = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: BILLING_PLAN.DISPLAY_PRICE.currency.toUpperCase(),
}).format(BILLING_PLAN.DISPLAY_PRICE.amount / 100);

export const MEET_TRIAL_SUMMARY = `No card required. Then ${monthlyPrice}/month if you subscribe. Compass Calendar is included.`;

export const MEET_COMPARISON_ROWS = [
  [
    "Price in USD",
    `${monthlyPrice}/month, billed monthly`,
    "$12/seat/month, billed monthly",
  ],
  ["Meeting types", "Up to 3", "Unlimited"],
  ["Availability and conflict checks", "Yes", "Yes"],
  ["Guests can reschedule or cancel", "Yes", "Yes"],
  ["Reminders", "Optional day-before email", "Custom reminder workflows"],
  [
    "Calendar workspace for managing your day",
    "Compass Calendar included",
    "Connect an external calendar",
  ],
  ["Collect payments at booking", "Not available", "Stripe or PayPal"],
  [
    "Group or multi-host meetings",
    "One host and one guest",
    "Group and collective events; round robin requires Teams",
  ],
] as const;

export const MEET_CALENDLY_MONTHLY_SOURCE_URL =
  "https://community.calendly.com/how-do-i-40/how-does-calendly-work-84";

export const MEET_CALENDLY_PRICING_URL = "https://calendly.com/pricing";

export const MEET_LANDING_META_DESCRIPTION =
  "Create a meeting scheduling link guests can book without an account. A simple Calendly alternative from Compass Calendar.";
