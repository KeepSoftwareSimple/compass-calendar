import { type ObjectId } from "mongodb";
import {
  type MeetPaymentTrialStatus,
  MeetPaymentTrialStatusSchema,
} from "@core/types/booking.contracts";
import { type Schema_User } from "@core/types/user.types";
import {
  ownsEmail,
  verifiedSignupCountFilter,
} from "@core/user/verified-signup.util";
import { bookingError } from "@backend/booking/booking.error";
import { meetHostPaymentsStatus } from "@backend/booking/services/meet-payment-host.service";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { emailSendRepository } from "@backend/email/email-send.repository";

const DAY_MS = 86_400_000;
export const MEET_PAYMENT_TRIAL_ENDING_STEP = "meet-payment-trial-ending";

type Trial = Schema_User["meetPaymentTrial"];
type TrialUser = Pick<
  Schema_User,
  "meetPaymentTrial" | "billing" | "emailConfirmedAt" | "google" | "identities"
>;

const isMeetPaymentTrialActive = (trial: Trial, now = new Date()): boolean =>
  Boolean(
    trial &&
      trial.startedAt.getTime() <= now.getTime() &&
      trial.endsAt.getTime() > now.getTime(),
  );

export function meetPaymentTrialStatusFor(
  user: TrialUser | null,
  now = new Date(),
): MeetPaymentTrialStatus {
  if (!user || !ownsEmail(user)) return { state: "unavailable" };
  // Former or current Stripe subscribers have already used paid access.
  if (
    user.billing?.stripeSubscriptionId ||
    user.billing?.subscriptionStatus === "active" ||
    user.billing?.subscriptionStatus === "past_due"
  ) {
    return { state: "unavailable" };
  }
  if (!user.meetPaymentTrial) return { state: "available" };
  return MeetPaymentTrialStatusSchema.parse({
    state: isMeetPaymentTrialActive(user.meetPaymentTrial, now)
      ? "active"
      : "expired",
    endsAt: user.meetPaymentTrial.endsAt.toISOString(),
  });
}

export async function getMeetPaymentTrialStatus(
  userId: ObjectId,
): Promise<MeetPaymentTrialStatus> {
  const user = await mongoService.user.findOne(
    { _id: userId },
    {
      projection: {
        meetPaymentTrial: 1,
        billing: 1,
        emailConfirmedAt: 1,
        "google.googleId": 1,
        identities: 1,
      },
    },
  );
  return meetPaymentTrialStatusFor(user);
}

/**
 * Stamp once on the user, not the booking page. Deleting a meeting type or
 * changing the link/merchant cannot restart the trial. Only start once Stripe
 * is ready, so verification never consumes the host's 30 days.
 */
export async function startMeetPaymentTrial(
  userId: ObjectId,
): Promise<MeetPaymentTrialStatus> {
  const existing = await getMeetPaymentTrialStatus(userId);
  if (existing.state === "active") return existing;
  if (existing.state !== "available") {
    throw bookingError(
      "BILLING_REQUIRED",
      "This account is not eligible for another paid-booking trial.",
    );
  }
  if ((await meetHostPaymentsStatus(userId)) !== "ready") {
    throw bookingError(
      "PAYMENT_UNAVAILABLE",
      "Finish Stripe setup before starting your paid-booking trial.",
    );
  }
  const now = new Date();
  const endsAt = new Date(now.getTime() + 30 * DAY_MS);
  const session = await mongoService.startSession();
  try {
    await session.withTransaction(async () => {
      const result = await mongoService.user.updateOne(
        {
          _id: userId,
          meetPaymentTrial: { $exists: false },
          "billing.stripeSubscriptionId": null,
          "billing.subscriptionStatus": { $nin: ["active", "past_due"] },
          ...verifiedSignupCountFilter(),
        },
        { $set: { meetPaymentTrial: { startedAt: now, endsAt } } },
        { session },
      );
      if (result.modifiedCount !== 1 || CONFIG.EMAIL_PROVIDER === undefined)
        return;
      // Atomic with the trial stamp. A reconnect or two tabs cannot extend the
      // trial or enqueue a duplicate transactional reminder.
      const sendAt = new Date(endsAt.getTime() - 7 * DAY_MS);
      await emailSendRepository.insertMany(
        [
          {
            _id: `${userId.toHexString()}:${MEET_PAYMENT_TRIAL_ENDING_STEP}`,
            userId,
            sequence: "billing",
            stepKey: MEET_PAYMENT_TRIAL_ENDING_STEP,
            status: "queued",
            sendAt,
            nextAttemptAt: sendAt,
          },
        ],
        session,
      );
    });
  } finally {
    await session.endSession();
  }
  const status = await getMeetPaymentTrialStatus(userId);
  if (status.state === "active") return status;
  throw bookingError(
    "BILLING_REQUIRED",
    "This account is not eligible for another paid-booking trial.",
  );
}
