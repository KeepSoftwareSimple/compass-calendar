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
    ],
    cta: {
      label: "Turn on weekly reflections",
      href: reflectionSettingsHref(),
    },
  },
  "trial-ending": {
    subject: "Your trial is ending soon",
    paragraphs: [
      "Your card on file will be charged when the trial ends so your workspace stays active.",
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
      "Your Compass trial ends in about two days. After that, your calendar stays where it is, but you can't make changes in it until you subscribe for $7.99 a month or $79.99 a year.",
      "If you use Compass Meet, your booking page keeps taking bookings on the free plan either way.",
      "You can subscribe anytime from the settings menu or the link below.",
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
