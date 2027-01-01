import { BILLING_PLAN } from "@core/constants/billing.constants";
import { CONFIG } from "@backend/common/constants/config.constants";
import {
  type WelcomeStepKey,
  welcomeStepValue,
} from "@backend/email/welcome-sequence";

export type WelcomeEmailContentEntry = {
  subject: string;
  paragraphs: readonly string[];
  cta: {
    label: string;
    href: string;
  };
};

const appUrl = (): string => CONFIG.FRONTEND_URL.replace(/\/$/, "");

/** Opens Settings > Notifications with the weekly reflection toggle focused. */
export const reflectionSettingsHref = (): string =>
  `${appUrl()}/?settings=notifications&focus=weekly-reflection`;

const billingSettingsHref = (): string => `${appUrl()}/?settings=billing`;

/** Settings > Billing, where the "give a month, get a month" link lives. */
export const referralSettingsHref = billingSettingsHref;

/** Compass Meetings's own app (link, meeting types, hours, calendars). */
const meetingsHref = (): string => `${appUrl()}/meetings`;

const monthlyPrice = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: BILLING_PLAN.DISPLAY_PRICE.currency.toUpperCase(),
}).format(BILLING_PLAN.DISPLAY_PRICE.amount / 100);

// TODO(copy): replace placeholder welcome drip copy before launch.
/**
 * Placeholder copy for the welcome drip. Real copy replaces this file only.
 *
 * CTA links must land on URLs calendar-web handles. Settings is a modal, not
 * a route, so `/settings/...` paths 404. `?settings=<page>` opens the modal
 * on that page (useSettingsSearchEntry) and `?meetingSetup=1` opens meeting
 * setup (useGuestMeetingSetupEntry). The email layout appends utm params, so
 * every href here must tolerate extra query params.
 */
/** What the Pro trial adds (paid sessions, one-time links) and what stays free. Matches resolveMeetAccess. */
const TRIAL_LOSES = "paid sessions and one-time booking links";
const FREE_FOREVER =
  "Compass Calendar, your booking link with up to three meeting types, unlimited bookings, and email reminders";

export const WELCOME_SEQUENCE_CONTENT: Record<
  WelcomeStepKey,
  WelcomeEmailContentEntry
> = {
  "cmd-k": {
    subject: "Welcome to Compass Calendar (0/5)",
    paragraphs: [
      "Watch Compass in action: https://youtu.be/o0zWOazrpHw",
      "Compass is designed to be driven with the keyboard.",
      "Press Cmd/Ctrl + K to open the command palette.",
    ],
    cta: {
      label: "Open Compass",
      href: appUrl(),
    },
  },
  "shortcut-list": {
    subject: '"?" (1/5)',
    paragraphs: [
      "Type ? to open the master shortcut list, then type to filter it.",
    ],
    cta: {
      label: "Try it",
      href: appUrl(),
    },
  },
  "jump-around": {
    subject: "Jumping (CMD/CTRL, f) (2/5)",
    paragraphs: [
      "Hold Cmd/Ctrl to reveal shortcuts, or type f to flash jump keys.",
    ],
    cta: {
      label: "Try it now",
      href: appUrl(),
    },
  },
  "adjusting-times": {
    subject: "Repositioning (SHIFT+↑↓←→) (3/5)",
    paragraphs: [
      "While focused on an event, type Shift + arrow keys to move it.",
    ],
    cta: {
      label: "Lay down some blocks",
      href: appUrl(),
    },
  },
  roundup: {
    subject: "Roundup (4/5)",
    paragraphs: [
      'Type g to go to a date, Cmd/Ctrl + Z to undo, and "meet" in the palette for your meeting page.',
    ],
    cta: {
      label: "Open Compass",
      href: appUrl(),
    },
  },
  "weekly-review": {
    subject: "A Sunday email worth opening (5/5)",
    paragraphs: [
      "Every Sunday at 10:30 a.m., Compass can email you a short reflection on your calendar: highlights from your week, memories from the same week in past years, your life in weeks, and a look at what's ahead so you can plan it.",
      "It takes about two minutes to read. If you turned it on while signing up, you're all set and your first one is on the way.",
      "If not, the button below opens Settings with the toggle ready: press Space or click to turn it on. You can pause it there any time.",
      "P.S. If a friend would like Compass too, your invite link gives them their first month free, and you get a free month once they subscribe. It's in Settings > Billing.",
    ],
    cta: {
      label: "Turn on weekly reflections",
      href: reflectionSettingsHref(),
    },
  },
  "meet-share": {
    subject: "Your booking page is on. Here’s where to put it",
    paragraphs: [
      "Your Compass Meetings page is turned on. Before sharing it, open your meeting page and check that guests can see the times you expect.",
      "Your booking link does the most work where clients already look: your email signature, website or social profiles.",
      "When you are ready, copy the link into a message to one client, or use Add to your website. If you're coming from Calendly, swap the old link wherever it lives.",
      "Want a meeting type only some clients can book, like a paid session or a VIP slot? Add it, check Hide from page, and send its Copy link to just those clients.",
      "When a client moves or cancels a meeting, they can say why, and the reason shows up in the alert email you get.",
    ],
    cta: {
      label: "Open your meeting page",
      href: meetingsHref(),
    },
  },
  "meet-turn-on": {
    subject: "Your booking page is saved but not on yet",
    paragraphs: [
      "You set up your Compass Meetings page, but it isn't on yet, so the link can't take bookings.",
      "Your hours, meeting length and calendar are already saved. Turning it on takes one click.",
    ],
    cta: {
      label: "Turn it on",
      href: meetingsHref(),
    },
  },
  "meet-no-bookings": {
    subject: "No bookings yet? Try this",
    paragraphs: [
      "Your booking page is on, but nobody has booked yet. That's normal in the first few days.",
      "Open your meeting page as a guest to check your times. You can do this without submitting a booking or payment. If it looks right, send the link to one client you would normally email about times.",
    ],
    cta: {
      label: "Open your meeting page",
      href: meetingsHref(),
    },
  },
  "meet-check-in": {
    subject: "How's Compass Meetings working for you?",
    paragraphs: [
      "You've had your booking page for about a week, and I'd love to hear how it's going.",
      "What's working, what's missing, and did anything get in your way? Just hit reply. I read every email.",
      "One tip for repeat clients: turn on guest thank-you emails in your meeting settings. Each one has a Book another time button that opens your page with the client's name, email and meeting type already filled in.",
      "Offer more than one meeting type? Use Move up and Move down in your meeting settings to put the one most clients want first. It's also the one your plain link opens.",
    ],
    cta: {
      label: "Open your meeting page",
      href: meetingsHref(),
    },
  },
  "trial-ending": {
    subject: "Your trial is ending soon",
    paragraphs: [
      "Your Compass Pro trial ends in about two days. Your card on file will be charged then to continue your Pro subscription.",
      `If you cancel, you lose: ${TRIAL_LOSES}.`,
      `Free forever: ${FREE_FOREVER}.`,
      "Review your plan anytime in Settings > Billing.",
    ],
    cta: {
      label: "View billing",
      href: billingSettingsHref(),
    },
  },
  "trial-ending-cardless": {
    subject: "Your Compass trial ends in two days",
    paragraphs: [
      "Your Compass Pro trial ends in about two days. You will not be charged automatically.",
      `When it ends, you lose: ${TRIAL_LOSES}.`,
      `Free forever: ${FREE_FOREVER}.`,
      `To keep Pro, subscribe for ${monthlyPrice} a ${BILLING_PLAN.DISPLAY_PRICE.interval} or $79.99 a year from the settings menu or the link below.`,
    ],
    cta: {
      label: "Subscribe",
      href: billingSettingsHref(),
    },
  },
};

export function getWelcomeEmailContent(
  stepKey: string,
): WelcomeEmailContentEntry | undefined {
  return welcomeStepValue(WELCOME_SEQUENCE_CONTENT, stepKey);
}
