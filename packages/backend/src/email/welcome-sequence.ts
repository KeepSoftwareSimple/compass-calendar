import { type ObjectId } from "mongodb";
import {
  type Schema_User,
  type Schema_UserBilling,
} from "@core/types/user.types";
import { type InsertEmailSendInput } from "@backend/email/email-send.repository";

export type ScheduleProfile = "real" | "fast";

export type WelcomeSequenceUser = {
  firstName?: string;
  billing?: Schema_UserBilling;
  emailPreferences?: Schema_User["emailPreferences"];
  isSynthetic?: boolean;
  /** The host's Compass Meetings page at send time, when they have saved one. */
  meet?: { enabled: boolean; bookings: number };
};

/** Someone who set up Compass Meetings came for booking, not keyboard tips. */
const hasMeetPage = (user: WelcomeSequenceUser): boolean => !!user.meet;
const hasLiveMeetPage = (user: WelcomeSequenceUser): boolean =>
  user.meet?.enabled === true;

export type EmailStep = {
  key: string;
  delayDays: number;
  skipIf?: (user: WelcomeSequenceUser) => boolean;
};

/**
 * The drip, and the single source of its step keys. `as const` is what lets
 * `WelcomeStepKey` fall out of this list, so the content map and the Resend
 * alias map are checked against it at compile time instead of being three
 * hand-maintained copies of the same step keys.
 */
export const WELCOME_SEQUENCE = [
  // Five daily keyboard tips followed by a weekly review introduction.
  // Hosts with a Meet page get the Meet steps below instead of the tips.
  { key: "cmd-k", delayDays: 0 },
  { key: "shortcut-list", delayDays: 1, skipIf: hasMeetPage },
  { key: "jump-around", delayDays: 2, skipIf: hasMeetPage },
  { key: "adjusting-times", delayDays: 3, skipIf: hasMeetPage },
  { key: "roundup", delayDays: 4, skipIf: hasMeetPage },
  { key: "weekly-review", delayDays: 5 },
  // Compass Meetings: share the live link, turn a saved page on, a nudge when
  // nothing is booked yet, and a check-in whose replies reach Tyler.
  { key: "meet-share", delayDays: 1, skipIf: (user) => !hasLiveMeetPage(user) },
  {
    key: "meet-turn-on",
    delayDays: 1,
    skipIf: (user) => !hasMeetPage(user) || hasLiveMeetPage(user),
  },
  {
    key: "meet-no-bookings",
    delayDays: 4,
    skipIf: (user) => !hasLiveMeetPage(user) || (user.meet?.bookings ?? 0) > 0,
  },
  {
    key: "meet-check-in",
    delayDays: 8,
    skipIf: (user) => !hasLiveMeetPage(user),
  },
  // Trial is BILLING_PLAN.TRIAL_LENGTH_DAYS (7): heads-up two days before it converts.
  {
    key: "trial-ending",
    delayDays: 5,
    skipIf: (user) =>
      user.billing?.subscriptionStatus === "active" ||
      !user.billing?.stripeSubscriptionId,
  },
  // Card-less trials (started at sign-up, email confirmation or Start trial).
  // Starting the trial reschedules this row to two days before it ends, so a
  // trial started late still gets it on time. Calendar is free, so the trial
  // only matters to hosts with a Meetings page; everyone else gets no email.
  {
    key: "trial-ending-cardless",
    delayDays: 5,
    skipIf: (user) =>
      !hasMeetPage(user) || !isCardlessTrialEndingSoon(user.billing),
  },
] as const satisfies readonly EmailStep[];

const TRIAL_ENDING_NOTICE_MS = 2 * 24 * 60 * 60 * 1000;
/** Slack so a row claimed a little early or late still sends. */
const TRIAL_ENDING_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

/** When the card-less trial-ending email should go out for this trial end. */
export function cardlessTrialEndingSendAt(trialEndsAt: Date): Date {
  return new Date(trialEndsAt.getTime() - TRIAL_ENDING_NOTICE_MS);
}

/** A card-less trial that is still running and ends within three days. */
export function isCardlessTrialEndingSoon(
  billing: Schema_UserBilling | undefined,
  now: Date = new Date(),
): boolean {
  if (billing?.subscriptionStatus !== "trialing") return false;
  if (billing.stripeSubscriptionId) return false;
  const endsAt = billing.trialEndsAt?.getTime();
  if (endsAt === undefined) return false;
  const remaining = endsAt - now.getTime();
  return remaining > 0 && remaining <= TRIAL_ENDING_WINDOW_MS;
}

export type WelcomeStepKey = (typeof WELCOME_SEQUENCE)[number]["key"];

/**
 * Narrows a `stepKey` read back from an `email_sends` row. Rows outlive the
 * sequence: a step dropped from the list leaves queued rows behind, so every
 * lookup keyed by step goes through this rather than asserting the cast.
 */
export const isWelcomeStepKey = (value: string): value is WelcomeStepKey =>
  WELCOME_SEQUENCE.some((step) => step.key === value);

/**
 * Reads a per-step map (content, Resend alias) with a row's `stepKey`, which
 * may name a step the sequence has since dropped.
 */
export function welcomeStepValue<T>(
  perStep: Record<WelcomeStepKey, T>,
  stepKey: string,
): T | undefined {
  return isWelcomeStepKey(stepKey) ? perStep[stepKey] : undefined;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export function stepDelayMs(step: EmailStep, profile: ScheduleProfile): number {
  const unitMs = profile === "fast" ? MINUTE_MS : DAY_MS;
  return step.delayDays * unitMs;
}

export function computeSendAt(
  signedUpAt: Date,
  step: EmailStep,
  profile: ScheduleProfile,
): Date {
  return new Date(signedUpAt.getTime() + stepDelayMs(step, profile));
}

export function buildWelcomeEnrollmentRows(
  userId: ObjectId,
  signedUpAt: Date,
  profile: ScheduleProfile,
): InsertEmailSendInput[] {
  return WELCOME_SEQUENCE.map((step) => {
    const sendAt = computeSendAt(signedUpAt, step, profile);
    return {
      _id: `${userId.toHexString()}:${step.key}`,
      userId,
      sequence: "welcome" as const,
      stepKey: step.key,
      status: "queued" as const,
      sendAt,
      nextAttemptAt: sendAt,
    };
  });
}

export function findWelcomeStep(stepKey: string): EmailStep | undefined {
  return WELCOME_SEQUENCE.find((step) => step.key === stepKey);
}
