import { type ClientSession, type ObjectId } from "mongodb";
import {
  isStaleLocalTrialingRow,
  resolveSubscriptionStatus,
} from "@core/billing/resolve-subscription-status";
import { BILLING_PLAN } from "@core/constants/billing.constants";
import { Status } from "@core/errors/status.codes";
import { type BillingStatusResponse } from "@core/types/billing.types";
import { EMAIL_CONFIRMATION_REQUIRED_CODE } from "@core/types/email-lifecycle.contracts";
import { type Schema_UserBilling } from "@core/types/user.types";
import {
  ownsEmail,
  verifiedSignupCountFilter,
} from "@core/user/verified-signup.util";
import { WRITE_ACCESS_BY_STATUS } from "@backend/billing/billing.constants";
import { BillingHttpError } from "@backend/billing/billing.errors";
import { CONFIG } from "@backend/common/constants/config.constants";
import {
  isBillingBypassed,
  isBillingEnforced,
  isStripeConfigured,
} from "@backend/common/constants/config.util";
import mongoService from "@backend/common/services/mongo.service";
import { emailSendRepository } from "@backend/email/email-send.repository";
import { cardlessTrialEndingSendAt } from "@backend/email/welcome-sequence";
import {
  isSyntheticAccount,
  shouldBypassBillingStatusForSynthetic,
} from "@backend/user/synthetic-account.service";

/**
 * Pure status derivation. Writability is a total map over the status union
 * so adding a state without deciding it is a compile error.
 *
 * Missing billing, a billing object with no `subscriptionStatus`, and
 * `none` surface as `awaiting_checkout` so the Start-trial gate shows.
 *
 * Stripe-backed `trialing` rows never self-expire locally: webhooks are
 * authoritative, so a late `active` event cannot lock out a customer whose
 * card just succeeded. Card-less local trials (legacy signup) resolve through
 * {@link resolveSubscriptionStatus}.
 */
export const deriveBillingStatus = (
  billing: Schema_UserBilling | undefined,
  now: Date = new Date(),
): BillingStatusResponse => {
  const storedStatus = billing?.subscriptionStatus;
  if (!billing || !storedStatus || storedStatus === "none") {
    return {
      subscriptionStatus: "awaiting_checkout",
      trialEndsAt: billing?.trialEndsAt?.toISOString() ?? null,
      isReadOnly: true,
      cancelAtPeriodEnd: false,
    };
  }

  const subscriptionStatus = resolveSubscriptionStatus(billing, now);

  return {
    subscriptionStatus,
    trialEndsAt: billing.trialEndsAt?.toISOString() ?? null,
    isReadOnly: !WRITE_ACCESS_BY_STATUS[subscriptionStatus],
    ...(subscriptionStatus === "trialing" && !billing.stripeSubscriptionId
      ? { isCardlessTrial: true }
      : {}),
    cancelAtPeriodEnd: billing.cancelAtPeriodEnd === true,
  };
};

const CARDLESS_TRIAL_ENDING_STEP = "trial-ending-cardless";

class BillingService {
  /** Starts once, including when multiple tabs submit at the same time. */
  startTrial = async (userId: string): Promise<BillingStatusResponse> => {
    if (!isBillingEnforced(CONFIG) || !isStripeConfigured(CONFIG)) {
      return this.getStatus(userId);
    }

    await stampCardlessTrial(mongoService.objectId(userId));
    const status = await this.getStatus(userId);
    if (status.subscriptionStatus === "awaiting_checkout") {
      // Usually the address is unconfirmed, but a verified account can also
      // stay awaiting_checkout (for example a legacy card-less trial row with
      // no end date). Only call it an email problem when it is one.
      const user = await mongoService.user.findOne(
        { _id: mongoService.objectId(userId) },
        {
          projection: {
            emailConfirmedAt: 1,
            "google.googleId": 1,
            identities: 1,
          },
        },
      );
      if (!user || !ownsEmail(user)) {
        throw new BillingHttpError(
          Status.FORBIDDEN,
          "Confirm your email before starting a trial. Then return here and try again.",
          undefined,
          EMAIL_CONFIRMATION_REQUIRED_CODE,
        );
      }
      throw new BillingHttpError(
        Status.FORBIDDEN,
        "Could not start your Pro trial. Try again, or subscribe to use paid Meetings features.",
      );
    }
    return status;
  };

  /**
   * Bypassed accounts report as `active` so the web gate stands down, matching
   * the write guard's early return -- including its ordering, so the list is
   * consulted only in a deployment that actually gates. Reported through this
   * authenticated route rather than the public `/api/config` payload, which
   * would leak the roster.
   */
  /**
   * The app's status read. Accounts created before trials started at sign-up
   * (or a password account confirmed before then) never got one; they get it
   * the next time they open Compass, so the 7 days start when they're back.
   */
  getStatusForApp = async (userId: string): Promise<BillingStatusResponse> => {
    if (isBillingEnforced(CONFIG) && isStripeConfigured(CONFIG)) {
      const _id = mongoService.objectId(userId);
      const user = await mongoService.user.findOne(
        { _id },
        { projection: { email: 1, isSynthetic: 1 } },
      );
      if (user && !isSyntheticAccount(user.email, user.isSynthetic)) {
        await stampCardlessTrial(_id);
      }
    }
    return this.getStatus(userId);
  };

  getStatus = async (userId: string): Promise<BillingStatusResponse> => {
    const user = await mongoService.user.findOne(
      { _id: mongoService.objectId(userId) },
      { projection: { billing: 1, email: 1, isSynthetic: 1 } },
    );
    if (!user) {
      throw new Error("User not found");
    }

    if (
      isBillingEnforced(CONFIG) &&
      isStripeConfigured(CONFIG) &&
      (isBillingBypassed(CONFIG, user.email) ||
        shouldBypassBillingStatusForSynthetic(user.email, user.isSynthetic))
    ) {
      return {
        subscriptionStatus: "active",
        trialEndsAt: null,
        isReadOnly: false,
        cancelAtPeriodEnd: false,
      };
    }

    const derived = deriveBillingStatus(user.billing);
    await persistResolvedLocalTrial(
      userId,
      user.billing,
      derived.subscriptionStatus,
    );
    return derived;
  };
}

/**
 * Starts the card-less trial for an account that owns its email and has never
 * had one. A no-op for everyone else, so callers can fire it freely.
 */
async function stampCardlessTrial(
  userId: ObjectId,
  now: Date = new Date(),
  session?: ClientSession,
): Promise<void> {
  const trialEndsAt = new Date(
    now.getTime() + BILLING_PLAN.TRIAL_LENGTH_DAYS * 86_400_000,
  );
  const result = await mongoService.user.updateOne(
    {
      _id: userId,
      "billing.trialStartedAt": null,
      "billing.trialEndsAt": null,
      "billing.stripeSubscriptionId": null,
      "billing.subscriptionStatus": {
        $in: [null, "none", "awaiting_checkout"],
      },
      ...verifiedSignupCountFilter(),
    },
    {
      $set: {
        "billing.subscriptionStatus": "trialing",
        "billing.trialStartedAt": now,
        "billing.trialEndsAt": trialEndsAt,
      },
    },
    { session },
  );
  if (result.modifiedCount === 1) {
    await scheduleCardlessTrialEndingEmail(userId, trialEndsAt, now, session);
  }
}

/**
 * Points the card-less "trial ending" email at two days before this trial
 * ends. The welcome enrollment queues the same row from sign-up; a trial that
 * starts later (Start trial, a backfill) moves it here instead.
 */
async function scheduleCardlessTrialEndingEmail(
  userId: ObjectId,
  trialEndsAt: Date,
  now: Date,
  session?: ClientSession,
): Promise<void> {
  if (CONFIG.EMAIL_PROVIDER === undefined) return;
  const sendAt = cardlessTrialEndingSendAt(trialEndsAt);
  const rowId = `${userId.toHexString()}:${CARDLESS_TRIAL_ENDING_STEP}`;
  await mongoService.emailSend.updateOne(
    { _id: rowId, status: { $in: ["queued", "skipped"] } },
    {
      $set: {
        status: "queued",
        sendAt,
        nextAttemptAt: sendAt,
        attemptCount: 0,
        lastError: null,
        updatedAt: now,
      },
    },
    { session },
  );
  await emailSendRepository.insertMany(
    [
      {
        _id: rowId,
        userId,
        sequence: "welcome",
        stepKey: CARDLESS_TRIAL_ENDING_STEP,
        status: "queued",
        sendAt,
        nextAttemptAt: sendAt,
      },
    ],
    session,
  );
}

/**
 * New accounts start writable: the trial begins at sign-up for verified logins
 * (Google, Microsoft, Apple) and at email confirmation for password accounts.
 * Unverified accounts are left alone by the filter in {@link stampCardlessTrial}.
 */
export async function startTrialForNewAccount(
  userId: ObjectId,
  now: Date = new Date(),
  session?: ClientSession,
): Promise<void> {
  if (!isBillingEnforced(CONFIG) || !isStripeConfigured(CONFIG)) return;
  await stampCardlessTrial(userId, now, session);
}

/** Idempotent write so Mongo reporting matches derived access for legacy rows. */
async function persistResolvedLocalTrial(
  userId: string,
  billing: Schema_UserBilling | undefined,
  resolvedStatus: BillingStatusResponse["subscriptionStatus"],
): Promise<void> {
  if (!billing || !isStaleLocalTrialingRow(billing)) return;

  await mongoService.user.updateOne(
    {
      _id: mongoService.objectId(userId),
      "billing.subscriptionStatus": "trialing",
      $or: [
        { "billing.stripeSubscriptionId": { $exists: false } },
        { "billing.stripeSubscriptionId": null },
      ],
    },
    { $set: { "billing.subscriptionStatus": resolvedStatus } },
  );
}

export default new BillingService();
