import { BILLING_PLAN } from "@core/constants/billing.constants";
import { SUPPORT_EMAIL } from "@core/constants/core.constants";

/** Canonical URL for the bare `/meet` landing page (SEO and Open Graph). */
export const MEET_LANDING_CANONICAL_URL =
  "https://www.compasscalendar.com/meet";

/** Browser tab title segment (brand suffix added by useBookingDocumentTitle). */
export const MEET_LANDING_DOCUMENT_TITLE =
  "Compass Meetings: Free Calendly alternative";

/** Full HTML document title for static shell and crawlers. */
export const MEET_LANDING_HTML_TITLE = `${MEET_LANDING_DOCUMENT_TITLE} | Compass`;

export const MEET_LANDING_HEADLINE = "More client meetings. Fewer emails.";

export const MEET_LANDING_SUPPORTING =
  "Send one free link instead of trading emails about times. Clients choose a time that fits your calendar, and both of you get the invite and reminders. Three meeting types, unlimited bookings, no card.";

export const MEET_GUARANTEE_HEADLINE =
  "Your booking link goes down? Get a year free.";

export const MEET_GUARANTEE_QUALIFICATION =
  "Get 12 months of Compass Pro if an active, published link is unusable for at least one continuous minute because of Compass. One award per account per rolling 12 months.";

/**
 * Where a host claims the guarantee. Named separately from SUPPORT_EMAIL so
 * claims can move to their own mailbox in one line, but never a second copy
 * of the address itself.
 */
export const MEET_GUARANTEE_SUPPORT_EMAIL = SUPPORT_EMAIL;

export const MEET_GUARANTEE_TERMS = [
  {
    title: "Who qualifies",
    body: "Free and paid Compass hosts with an active, published meeting link. If guests cannot use that link for at least one continuous minute because of Compass, you qualify for 12 months of Compass Pro at no charge. One award per account per rolling 12 months.",
  },
  {
    title: "What counts",
    body: "Compass failures include our calendar and payment integration failures. A full calendar, intentionally disabled link or unavailable time, declined card, or a genuinely external provider outage independently confirmed as not caused by Compass does not qualify.",
  },
  {
    title: "How the year works",
    body: "Paid subscribers get the free year after their current paid period. Free hosts get a courtesy year, which ends without a charge or a card. We confirm your dates and any renewal terms before applying the award. Existing cancellation rights remain. There is no cash alternative.",
  },
  {
    title: "Tell us what happened",
    body: "Report the problem within 30 days. Include your booking link, approximate time and time zone, and what your guest saw. A screenshot is optional. We consider your evidence, even if our monitors missed the failure.",
  },
] as const;

/** Feature cards. Only list features that ship (docs/features/booking.md). */
export const MEET_LANDING_FEATURES = [
  {
    icon: "envelope",
    title: "Reminders, both ways",
    body: "Email reminders for you and your guest, with links to reschedule or cancel. Included free.",
  },
  {
    icon: "calendar",
    title: "Keep your calendar clear",
    body: "Only open times show, checked against the calendars you choose. A slot someone just booked is no longer available.",
  },
  {
    icon: "cursor",
    title: "Easy for your clients",
    body: "Guests pick a time in their own time zone. They don’t need an account, and they can reschedule or cancel on their own.",
  },
  {
    icon: "meet",
    title: "Show up, ready to meet",
    body: "Add a Google Meet or Teams link automatically on a supported destination calendar, or set a place or phone number.",
  },
  {
    icon: "check",
    title: "Room to breathe",
    body: "Add buffers between meetings, a daily meeting limit and minimum notice, so your day doesn’t fill up.",
  },
  {
    icon: "calendar",
    title: "Works with your calendar",
    body: "Connect Google or Microsoft. Bookings land on the calendar you already use, with an invite for your guest.",
  },
] as const;

/** Short trust line under the hero. */
export const MEET_LANDING_PROOF = [
  "Google and Microsoft calendars",
  "Google Meet and Teams links",
  "Reminders for you and your guests",
  "Open source",
] as const;

export const MEET_LANDING_CTA_LABEL = "Get a free booking link";
export const MEET_LANDING_PRICING_CTA_LABEL = "See pricing";

const monthlyPrice = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: BILLING_PLAN.DISPLAY_PRICE.currency.toUpperCase(),
}).format(BILLING_PLAN.DISPLAY_PRICE.amount / 100);

export const MEET_FREE_SUMMARY = "Unlimited bookings. No card or trial.";

export const MEET_PAYMENT_TRIAL_HEADLINE = "Try paid bookings free for 30 days";
export const MEET_PAYMENT_TRIAL_LEDE =
  "Get paid before you meet. Eligible hosts can start their 30-day paid-booking trial after Stripe is ready, without a Compass billing card or automatic charge.";
export const MEET_PAYMENT_TRIAL_TERMS = `One trial per verified, eligible account; current and former Compass Pro subscribers are not eligible. Subscribe for ${monthlyPrice}/month if you want to keep taking paid bookings. Free meeting types keep working and existing bookings remain. New paid bookings pause when the trial ends unless you have paid access. Standard Stripe processing fees apply; Compass charges no transaction fee.`;

export const MEET_COMPARE_HEADING = "The Calendly alternative";
export const MEET_COMPARE_LEDE =
  "Compass Meetings is a Calendly alternative for independent consultants who meet with clients often, like fractional CTOs, architects and product or growth advisors. You get the booking link, the reminders and the calendar checks, without Calendly’s complexity or its monthly bill.";

export const MEET_COMPARISON_ROWS = [
  ["Price", "$0", "$0"],
  ["Active meeting types", "Up to 3", "1 event type"],
  ["Bookings", "Unlimited", "Unlimited"],
  ["Availability and conflict checks", "Yes", "Yes"],
  ["Guests can reschedule or cancel", "Yes", "Yes"],
  ["Automatic email reminders", "Included for host and guest", "Not included"],
  [
    "Paid plan",
    `${monthlyPrice}/month, includes a full calendar app`,
    "$12 per seat per month",
  ],
] as const;

export const MEET_PRICING_HEADING =
  "One link free. Everything for one small price.";
export const MEET_PRICING_LEDE =
  "Start free with up to three meeting types and stay free for as long as you like. When you want more, one subscription covers both Compass Meetings and Compass Calendar.";

export const MEET_PRICING_PLANS = [
  {
    name: "Meetings Free",
    price: "$0",
    cadence: "forever",
    summary: "Everything you need to take bookings.",
    features: [
      "Up to 3 meeting types",
      "Meetings from 15 minutes to 2 hours",
      "Unlimited bookings",
      "Email reminders for you and your guests",
      "Google Meet or Teams links",
      "Buffers, notice and a daily limit",
    ],
    featured: false,
  },
  {
    name: "Compass Pro",
    price: monthlyPrice,
    cadence: "per month",
    summary: `Compass Meetings plus the full Compass Calendar. Separate ${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day Calendar trial.`,
    features: [
      "Everything in Meetings Free",
      "Paid sessions, no Compass transaction fee",
      "One-time booking links",
      "Remove Compass branding from invites",
      "Compass Calendar, the fast calendar",
    ],
    featured: true,
  },
] as const;

export const MEET_PRICING_NOTE =
  "For comparison, Calendly Standard is $12 per seat per month, billed monthly.";

export const MEET_SWITCH_HEADING = "Switch one link, not your whole business";
export const MEET_SWITCH_LEDE =
  "Keep your existing Calendly bookings where they are. Set up your Compass link, book a test meeting with yourself, then swap the old link wherever you share it.";
export const MEET_SWITCH_NOTE =
  "Keep Calendly active until you’ve checked your hours and seen a test booking land on the right calendar. Compass doesn’t move or manage existing Calendly appointments.";

export const MEET_FOUNDER_HEADING = "Made by a calendar fanatic";
export const MEET_FOUNDER_BODY =
  "During middle school I planned every minute of my day in my notebook—Ben Franklin style. When I learned to code, I started building apps that helped me manage time while keeping my sanity. The Compass suite has come a long way since, but I'm still the guy obsessing over the details and replying to your emails.";
export const MEET_FOUNDER_NAME = "Tyler Dane";
export const MEET_FOUNDER_TITLE = "Founder, Compass Calendar";
export const MEET_FOUNDER_PHOTO_URL = "/for/bujo/tyler-dane.jpg";
export const MEET_ABOUT_HREF = "/about";

export type MeetTestimonial = {
  quote: string;
  name: string;
  /** What they do, e.g. "Career coach". */
  role: string;
};

export const MEET_TESTIMONIALS_HEADING = "What hosts say";

/**
 * Real quotes from real hosts, used with their permission. The section stays
 * hidden while this is empty; never add a made-up quote.
 */
export const MEET_TESTIMONIALS: readonly MeetTestimonial[] = [];

export const MEET_FAQ_HEADING = "Questions, answered";

export const MEET_FAQS = [
  {
    question: "Is Compass Meetings really free?",
    answer:
      "Yes. Up to three meeting types with unlimited bookings and reminders are free for as long as you use them. You don’t need a card, and there’s no trial that runs out.",
  },
  {
    question: "What does the paid plan add?",
    answer: `Paid bookings through Stripe, one-time booking links and the option to remove Compass branding from invites. It also includes Compass Calendar, our fast calendar. Compass Pro is ${monthlyPrice} a month; the Calendar has a ${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day trial.`,
  },
  {
    question: "Can I try paid bookings?",
    answer: `${MEET_PAYMENT_TRIAL_LEDE} ${MEET_PAYMENT_TRIAL_TERMS}`,
  },
  {
    question: "Which calendars and video tools does it work with?",
    answer:
      "Compass can add Google Meet links on supported Google calendars and Teams links on supported Microsoft calendars. Bookings on iCloud calendars don’t add a video link. You can set a place or phone number instead.",
  },
  {
    question: "Will it double-book me?",
    answer:
      "No. Compass checks the calendars you choose before showing a time, and checks again when your guest confirms. If someone else just took that time, the booking is refused and your guest picks another.",
  },
  {
    question: "Do my clients need an account?",
    answer:
      "No. They pick a time, enter their name and email, and get a calendar invite. Every invite and reminder has links to reschedule or cancel.",
  },
  {
    question: "When do reminders go out?",
    answer:
      "If you book more than a day ahead, reminders go out 24 hours before. For bookings closer in, they go out an hour before. If the meeting is less than an hour away, the calendar invite is your heads-up.",
  },
  {
    question: "How do I move over from Calendly?",
    answer:
      "Connect your calendar, set your hours and share your new link. You can keep Calendly running until you’re ready, since existing bookings stay on your calendar either way.",
  },
  {
    question: "What happens if I stop paying?",
    answer:
      "Free meeting types keep working and existing meetings stay on your calendar. Paid meeting types stop accepting new bookings when your paid-booking trial or Compass Pro access ends. You can’t create new one-time links on the free plan.",
  },
  {
    question: "Can it take payments or book a team?",
    answer:
      "With Compass Pro or an active paid-booking trial, connect Stripe to charge for one-on-one meetings in US dollars by card before the booking is confirmed. Payments go to your own Stripe account; Compass charges no transaction fee. Standard Stripe processing fees apply. Team scheduling isn’t available yet.",
  },
  {
    question: "Can I put it on my website?",
    answer:
      "Yes. In Settings, Add to your website has two options: an inline embed that shows your meeting page right on your site, so guests book without leaving it, or a Book a time button that opens it in a new tab. Paste either into your site builder.",
  },
] as const;

export const MEET_CLOSING_HEADING = "Give clients an easy way to book";
export const MEET_CLOSING_BODY =
  "One free link, unlimited bookings, reminders included. Set it up and send it to the next client who asks when you’re free.";

export const MEET_LANDING_META_DESCRIPTION =
  "Compass Meetings is a free Calendly alternative for client calls. Spend less time arranging meetings with one booking link, three meeting types, and free reminders. No card needed.";

export const MEET_LANDING_EYEBROW = "Compass Meetings";

export const MEET_LANDING_STEPS = [
  {
    icon: "calendar",
    title: "Set your hours",
    body: "Connect a calendar and choose when people can book.",
  },
  {
    icon: "envelope",
    title: "Share your link",
    body: "Guests see open times in their own time zone and don’t need an account.",
  },
  {
    icon: "meet",
    title: "Meet",
    body: "Bookings land on your calendar. Guests can move or cancel from their invite.",
  },
] as const;

/** Words inside the decorative hero illustration. */
export const MEET_SCENE_TITLE = "meet / alex-chen";
export const MEET_SCENE_HOST = "Alex Chen";
export const MEET_SCENE_MEETING = "Intro call · 30 min";
export const MEET_SCENE_DAYS = [
  { day: "Mon", slots: ["9:00", null, "2:00"] },
  { day: "Tue", slots: [null, "11:30", "3:30"] },
  { day: "Wed", slots: ["10:30", "1:00", null] },
  { day: "Thu", slots: ["9:30", null, "4:00"] },
] as const;
export const MEET_SCENE_BOOKED = {
  time: "10:30",
  label: "Booked: Wed, 10:30 AM",
} as const;
export const MEET_SCENE_TIME_ZONE = "Shown in your guest’s time zone";
export const MEET_SCENE_INVITE = "Invite sent to you both";
export const MEET_SCENE_WAITING = "Waiting for a guest to pick a time";
