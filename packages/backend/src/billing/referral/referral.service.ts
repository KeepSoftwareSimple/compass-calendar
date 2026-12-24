import type Stripe from "stripe";
import { Status } from "@core/errors/status.codes";
import { Logger } from "@core/logger/winston.logger";
import {
  REFERRAL_CODE_ALPHABET,
  REFERRAL_CODE_LENGTH,
  REFERRAL_QUERY_PARAM,
  type ReferralSummaryResponse,
} from "@core/types/referral.types";
import { isDuplicateKeyError } from "@core/util/mongo-duplicate-key.util";
import { canonicalInboxEmail } from "@core/util/referral-email.util";
import { BillingHttpError } from "@backend/billing/billing.errors";
import { referralAnalytics } from "@backend/billing/referral/referral.analytics";
import {
  type StripeBillingGateway,
  stripeBillingGateway,
} from "@backend/billing/services/stripe.client";
import { CONFIG } from "@backend/common/constants/config.constants";
import { isStripeConfigured } from "@backend/common/constants/config.util";
import mongoService from "@backend/common/services/mongo.service";
import { isSyntheticAccount } from "@backend/user/synthetic-account.service";
import { randomInt } from "node:crypto";

const logger = Logger("app:referral");

/**
 * One Stripe coupon carries both sides of the offer: the friend gets it at
 * Checkout, and the sharer gets the same amount as account credit. It has a
 * fixed id so test and live mode match without a config key. Created by hand
 * in each Stripe mode: amount off, USD, duration once.
 */
export const REFERRAL_COUPON_ID = "compass-referral-month";

/** At most a year of free months per account, so a link can't farm credit. */
export const REFERRAL_MAX_CREDITS = 12;

/** A link only counts for an account that is days old, not a returning one. */
export const REFERRAL_CLAIM_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const COUPON_CACHE_MS = 10 * 60 * 1000;

type ReferralCredit = NonNullable<ReferralSummaryResponse["credit"]>;

export type ReferralClaimRejection =
  | "unavailable"
  | "unknown_code"
  | "own_code"
  | "same_person"
  | "already_referred"
  | "not_new"
  | "synthetic";

const appUrl = (): string => CONFIG.FRONTEND_URL.replace(/\/+$/, "");

export const referralUrl = (code: string): string =>
  `${appUrl()}/?${REFERRAL_QUERY_PARAM}=${code}`;

export const generateReferralCode = (): string =>
  Array.from(
    { length: REFERRAL_CODE_LENGTH },
    () => REFERRAL_CODE_ALPHABET[randomInt(REFERRAL_CODE_ALPHABET.length)],
  ).join("");

export class ReferralService {
  #coupon: { value: ReferralCredit | null; at: number } | undefined;

  constructor(
    private readonly stripe: StripeBillingGateway = stripeBillingGateway,
  ) {}

  /** Referrals pay out in Stripe, so they exist only where Stripe does. */
  isAvailable = (): boolean => isStripeConfigured(CONFIG);

  /** Clears the cached coupon (tests only). */
  resetCacheForTests = (): void => {
    this.#coupon = undefined;
  };

  /** The amount each side gets, or null when the coupon is missing or off. */
  getCredit = async (): Promise<ReferralCredit | null> => {
    const now = Date.now();
    if (this.#coupon && now - this.#coupon.at < COUPON_CACHE_MS) {
      return this.#coupon.value;
    }
    let value: ReferralCredit | null = null;
    try {
      const coupon = await this.stripe.retrieveCoupon(REFERRAL_COUPON_ID);
      if (coupon.valid && coupon.amount_off && coupon.currency) {
        value = { amount: coupon.amount_off, currency: coupon.currency };
      }
    } catch (error) {
      logger.warn(
        `Referral coupon ${REFERRAL_COUPON_ID} unavailable: ${
          error instanceof Error ? error.message : "unknown"
        }`,
      );
    }
    this.#coupon = { value, at: now };
    return value;
  };

  /** This account's code, created on first use. */
  ensureCode = async (userId: string): Promise<string> => {
    const _id = mongoService.objectId(userId);
    for (let attempt = 0; attempt < 5; attempt++) {
      const user = await mongoService.user.findOne(
        { _id },
        { projection: { "referral.code": 1 } },
      );
      if (!user) throw new Error("User not found");
      if (user.referral?.code) return user.referral.code;
      try {
        await mongoService.user.updateOne(
          { _id, "referral.code": { $exists: false } },
          { $set: { "referral.code": generateReferralCode() } },
        );
      } catch (error) {
        // Another account already holds this code; draw again.
        if (!isDuplicateKeyError(error)) throw error;
      }
    }
    throw new Error("Could not create a referral code");
  };

  getSummary = async (userId: string): Promise<ReferralSummaryResponse> => {
    if (!this.isAvailable()) {
      throw new BillingHttpError(
        Status.NOT_FOUND,
        "Referrals are not available here.",
      );
    }
    const code = await this.ensureCode(userId);
    const [user, signedUp, rewarded, credit] = await Promise.all([
      mongoService.user.findOne(
        { _id: mongoService.objectId(userId) },
        { projection: { referral: 1, "billing.stripeSubscriptionId": 1 } },
      ),
      mongoService.user.countDocuments({
        "referral.referredByUserId": userId,
      }),
      mongoService.user.countDocuments({
        "referral.referredByUserId": userId,
        "referral.rewardedAt": { $exists: true },
      }),
      this.getCredit(),
    ]);
    return {
      code,
      url: referralUrl(code),
      signedUp,
      rewarded,
      credit,
      referredDiscountPending:
        Boolean(user?.referral?.referredByUserId) &&
        !user?.billing?.stripeSubscriptionId &&
        credit !== null,
    };
  };

  /**
   * Records which friend's link brought a new account in. Only a brand new
   * account that never subscribed can claim, once, and never its own code or
   * one belonging to the same inbox under another spelling.
   */
  claim = async (
    userId: string,
    rawCode: string,
    now: Date = new Date(),
  ): Promise<
    { claimed: true } | { claimed: false; reason: ReferralClaimRejection }
  > => {
    if (!this.isAvailable()) return { claimed: false, reason: "unavailable" };
    const code = rawCode.trim().toUpperCase();
    const _id = mongoService.objectId(userId);
    const [user, referrer] = await Promise.all([
      mongoService.user.findOne({ _id }),
      mongoService.user.findOne({ "referral.code": code }),
    ]);
    if (!user) throw new Error("User not found");
    if (!referrer) return { claimed: false, reason: "unknown_code" };
    if (referrer._id.equals(_id)) {
      return { claimed: false, reason: "own_code" };
    }
    if (user.referral?.referredByUserId) {
      return { claimed: false, reason: "already_referred" };
    }
    if (
      isSyntheticAccount(user.email, user.isSynthetic) ||
      isSyntheticAccount(referrer.email, referrer.isSynthetic)
    ) {
      return { claimed: false, reason: "synthetic" };
    }
    if (
      canonicalInboxEmail(user.email) === canonicalInboxEmail(referrer.email)
    ) {
      return { claimed: false, reason: "same_person" };
    }
    const signedUpAt = user.signedUpAt ?? _id.getTimestamp();
    if (
      user.billing?.stripeSubscriptionId ||
      now.getTime() - signedUpAt.getTime() > REFERRAL_CLAIM_WINDOW_MS
    ) {
      return { claimed: false, reason: "not_new" };
    }

    const referrerId = referrer._id.toHexString();
    const result = await mongoService.user.updateOne(
      {
        _id,
        "referral.referredByUserId": { $exists: false },
        "billing.stripeSubscriptionId": { $in: [null] },
      },
      {
        $set: {
          "referral.referredByUserId": referrerId,
          "referral.referredByCode": code,
          "referral.referredAt": now,
        },
      },
    );
    if (result.modifiedCount !== 1) {
      return { claimed: false, reason: "already_referred" };
    }

    await referralAnalytics.capture({
      event: "referral_signed_up",
      userId,
      properties: { referral_code: code, referrer_id: referrerId },
      personProperties: { referred: true, referred_by_code: code },
    });
    return { claimed: true };
  };

  /**
   * The friend's discount at Checkout: the referral coupon, for an account a
   * friend referred that has never had a subscription.
   */
  checkoutCouponFor = async (user: {
    referral?: { referredByUserId?: string };
    billing?: { stripeSubscriptionId?: string };
  }): Promise<string | undefined> => {
    if (!user.referral?.referredByUserId) return undefined;
    if (user.billing?.stripeSubscriptionId) return undefined;
    return (await this.getCredit()) ? REFERRAL_COUPON_ID : undefined;
  };

  /**
   * Credits the friend who shared the link once this account makes its first
   * real payment. A $0 invoice (the free first month) doesn't count, so an
   * account that never pays never earns anyone anything.
   */
  rewardForPaidInvoice = async (
    userId: string,
    invoice: Pick<Stripe.Invoice, "id" | "amount_paid" | "currency">,
    now: Date = new Date(),
  ): Promise<"credited" | "skipped"> => {
    if (!this.isAvailable() || (invoice.amount_paid ?? 0) <= 0) {
      return "skipped";
    }
    const _id = mongoService.objectId(userId);
    const referee = await mongoService.user.findOne({ _id });
    const referrerId = referee?.referral?.referredByUserId;
    if (!referee || !referrerId || referee.referral?.rewardedAt) {
      return "skipped";
    }
    if (isSyntheticAccount(referee.email, referee.isSynthetic)) {
      return "skipped";
    }

    const referrer = await mongoService.user.findOne({
      _id: mongoService.objectId(referrerId),
    });
    if (!referrer) return "skipped";
    const alreadyRewarded = await mongoService.user.countDocuments({
      "referral.referredByUserId": referrerId,
      "referral.rewardedAt": { $exists: true },
    });
    if (alreadyRewarded >= REFERRAL_MAX_CREDITS) {
      logger.info(`Referral credit cap reached for ${referrerId}`);
      return "skipped";
    }
    const credit = await this.getCredit();
    if (!credit) return "skipped";

    // Claim the reward first so concurrent webhook deliveries credit once.
    const claimed = await mongoService.user.updateOne(
      { _id, "referral.rewardedAt": { $exists: false } },
      { $set: { "referral.rewardedAt": now } },
    );
    if (claimed.modifiedCount !== 1) return "skipped";

    try {
      const customerId = await this.ensureCustomer(referrerId, referrer);
      await this.stripe.createCustomerBalanceTransaction(
        customerId,
        {
          amount: -credit.amount,
          currency: credit.currency,
          description: "Referral credit: a friend you invited subscribed",
          metadata: { compassReferralRefereeId: userId },
        },
        { idempotencyKey: `compass-referral-credit-${userId}` },
      );
    } catch (error) {
      // Let the webhook retry grant it.
      await mongoService.user.updateOne(
        { _id, "referral.rewardedAt": now },
        { $unset: { "referral.rewardedAt": "" } },
      );
      throw error;
    }

    const code = referee.referral?.referredByCode ?? "";
    await Promise.all([
      referralAnalytics.capture({
        event: "referral_converted",
        userId,
        properties: {
          referral_code: code,
          referrer_id: referrerId,
          invoice_id: invoice.id ?? "",
          amount_paid: invoice.amount_paid ?? 0,
          currency: invoice.currency ?? "unknown",
        },
      }),
      referralAnalytics.capture({
        event: "referral_credit_granted",
        userId: referrerId,
        properties: {
          referral_code: code,
          referee_id: userId,
          credit_amount: credit.amount,
          currency: credit.currency,
        },
      }),
    ]);
    return "credited";
  };

  /**
   * A sharer still on the free trial (or Meet's free plan) has no Stripe
   * customer yet. Creating it with Checkout's own idempotency key means their
   * credit waits there and comes off their first invoice.
   */
  private ensureCustomer = async (
    referrerId: string,
    referrer: { email: string; billing?: { stripeCustomerId?: string } },
  ): Promise<string> => {
    const existing = referrer.billing?.stripeCustomerId;
    if (existing) return existing;
    const customer = await this.stripe.createCustomer(
      { email: referrer.email, metadata: { compassUserId: referrerId } },
      { idempotencyKey: `compass-customer-${referrerId}` },
    );
    await mongoService.user.updateOne(
      {
        _id: mongoService.objectId(referrerId),
        "billing.stripeCustomerId": { $in: [null] },
      },
      { $set: { "billing.stripeCustomerId": customer.id } },
    );
    return customer.id;
  };
}

export default new ReferralService();
