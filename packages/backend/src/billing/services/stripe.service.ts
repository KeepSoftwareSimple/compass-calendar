import type Stripe from "stripe";
import { isSyntheticAccountEmail } from "@core/analytics/synthetic-account.util";
import { Status } from "@core/errors/status.codes";
import {
  type BillingCheckoutRequest,
  type BillingCheckoutResponse,
  type BillingStatusResponse,
  type BillingSubscriptionResponse,
} from "@core/types/billing.types";
import { type Schema_UserBilling } from "@core/types/user.types";
import {
  BILLING_PLAN,
  getStripePriceId,
} from "@backend/billing/billing.constants";
import {
  BillingHttpError,
  wrapStripeFailure,
} from "@backend/billing/billing.errors";
import { syntheticCheckoutSessionMetadata } from "@backend/billing/checkout-session-synthetic.util";
import referralService, {
  type ReferralService,
} from "@backend/billing/referral/referral.service";
import billingService from "@backend/billing/services/billing.service";
import { applySubscription } from "@backend/billing/services/billing.webhook.service";
import {
  type StripeBillingGateway,
  stripeBillingGateway,
} from "@backend/billing/services/stripe.client";
import { stripeExpandableId } from "@backend/billing/stripe-expandable-id.util";
import { CONFIG } from "@backend/common/constants/config.constants";
import { isStripeConfigured } from "@backend/common/constants/config.util";
import mongoService from "@backend/common/services/mongo.service";
import { isPosthogSyntheticAccount } from "@backend/user/posthog-synthetic-account.util";

const CHECKOUT_IDEMPOTENCY_PREFIX = "compass-checkout-v12";

const ALREADY_SUBSCRIBED =
  "You already have a subscription. Manage it under Settings > Billing.";

function syntheticJourneyCheckoutDiscounts(user: {
  email: string;
  isSynthetic?: boolean;
}): Array<{ coupon: string } | { promotion_code: string }> | undefined {
  const discountId = CONFIG.STRIPE_SYNTHETIC_JOURNEY_DISCOUNT_ID;
  if (!discountId) return undefined;
  const synthetic =
    user.isSynthetic === true ||
    isSyntheticAccountEmail(user.email, CONFIG.SYNTHETIC_JOURNEY_EMAILS);
  if (!synthetic) return undefined;
  if (discountId.startsWith("promo_")) {
    return [{ promotion_code: discountId }];
  }
  return [{ coupon: discountId }];
}

const TRIAL_CANCEL_WITHOUT_CARD = {
  trial_settings: {
    end_behavior: { missing_payment_method: "cancel" as const },
  },
};

type CheckoutTrialFields =
  | {
      trial_period_days: number;
      trial_settings: typeof TRIAL_CANCEL_WITHOUT_CARD.trial_settings;
    }
  | Record<string, never>;

/**
 * New Checkout grants a 7-day trial when the account has never started one.
 * Legacy rows with `trialStartedAt` but no subscription charge immediately.
 */
const checkoutTrialFields = (
  billing: Schema_UserBilling | undefined,
): CheckoutTrialFields => {
  if (billing?.stripeSubscriptionId) {
    return {};
  }
  if (!billing?.trialStartedAt) {
    return {
      trial_period_days: BILLING_PLAN.TRIAL_LENGTH_DAYS,
      ...TRIAL_CANCEL_WITHOUT_CARD,
    };
  }
  return {};
};

type CheckoutSessionResult = Awaited<
  ReturnType<StripeBillingGateway["createCheckoutSession"]>
>;

const checkoutReturnParams = (): {
  ui_mode: "embedded_page";
  redirect_on_completion: "never";
} => ({ ui_mode: "embedded_page", redirect_on_completion: "never" });

const checkoutResponse = (
  session: CheckoutSessionResult,
): BillingCheckoutResponse => {
  if (!session.client_secret) {
    throw new Error("Stripe Checkout did not return a client secret");
  }
  return { clientSecret: session.client_secret };
};

export class StripeService {
  constructor(
    private readonly stripe: StripeBillingGateway = stripeBillingGateway,
    private readonly referrals: Pick<
      ReferralService,
      "checkoutCouponFor"
    > = referralService,
  ) {}

  /**
   * Account deletion is deliberately stronger than cancelling a plan: deleting
   * the Stripe customer immediately ends every subscription and removes saved
   * payment details. Stripe retains the financial history it is required to
   * keep, but Compass must never leave a trial able to convert after its local
   * account is gone.
   */
  deleteCustomerForAccount = async (userId: string): Promise<void> => {
    const user = await mongoService.user.findOne({
      _id: mongoService.objectId(userId),
    });
    const customerId = user?.billing?.stripeCustomerId;

    // Accounts that never reached Checkout have nothing in Stripe to remove.
    if (!customerId) return;
    if (!isStripeConfigured(CONFIG)) {
      throw new Error(
        "Stripe is not configured for an account with billing data",
      );
    }

    try {
      await this.stripe.deleteCustomer(customerId, {
        idempotencyKey: `compass-account-delete-${userId}`,
      });
    } catch (error) {
      // A prior attempt may have completed in Stripe before a transient error
      // stopped the local deletion. Treat that retry as success so deletion is
      // safely repeatable rather than marooning an already-cancelled account.
      if (isMissingStripeCustomer(error)) {
        return;
      }
      wrapStripeFailure(error);
    }
  };

  createCheckoutSession = async (
    userId: string,
    options: BillingCheckoutRequest = {},
  ): Promise<BillingCheckoutResponse> => {
    if (!isStripeConfigured(CONFIG)) {
      throw new Error("Stripe is not configured");
    }

    const _id = mongoService.objectId(userId);
    const user = await mongoService.user.findOne({ _id });
    if (!user) {
      throw new Error("User not found");
    }

    const liveStatus = user.billing?.subscriptionStatus;
    const hasLiveSubscription =
      Boolean(user.billing?.stripeSubscriptionId) &&
      (liveStatus === "trialing" ||
        liveStatus === "active" ||
        liveStatus === "past_due");
    if (hasLiveSubscription) {
      throw new BillingHttpError(Status.CONFLICT, ALREADY_SUBSCRIBED);
    }

    let customerId = user.billing?.stripeCustomerId;
    const trialFields = checkoutTrialFields(user.billing);
    const syntheticDiscounts = syntheticJourneyCheckoutDiscounts(user);
    const [priceId, promotionCode] = await Promise.all([
      this.checkoutPriceId(options.plan),
      options.promotionCode && !syntheticDiscounts
        ? this.getCheckoutPromotion(options.promotionCode)
        : undefined,
    ]);

    if (
      promotionCode?.restrictions.first_time_transaction &&
      user.billing?.stripeSubscriptionId
    ) {
      throw new BillingHttpError(
        Status.BAD_REQUEST,
        "This offer is for new subscribers. Your account has already started a subscription.",
      );
    }

    if (!customerId) {
      const customer = await this.stripe
        .createCustomer(
          {
            email: user.email,
            metadata: { compassUserId: userId },
          },
          { idempotencyKey: `compass-customer-${userId}` },
        )
        .catch(wrapStripeFailure);
      customerId = customer.id;
      await mongoService.user.updateOne(
        { _id },
        {
          $set: {
            "billing.stripeCustomerId": customerId,
            ...(!user.billing?.subscriptionStatus ||
            user.billing.subscriptionStatus === "none"
              ? { "billing.subscriptionStatus": "awaiting_checkout" }
              : {}),
          },
        },
      );
    }

    // A code typed at Checkout wins over a friend's referral; they don't stack.
    const referralCoupon =
      syntheticDiscounts || promotionCode
        ? undefined
        : await this.referrals.checkoutCouponFor(user);
    const discounts =
      syntheticDiscounts ??
      (promotionCode
        ? [{ promotion_code: promotionCode.id }]
        : referralCoupon
          ? [{ coupon: referralCoupon }]
          : undefined);
    const syntheticJourneyCheckout = syntheticDiscounts !== undefined;
    const variant = JSON.stringify([priceId, discounts ?? null, trialFields]);
    const latest = await this.stripe
      .latestSubscriptionCheckout(customerId)
      .catch(wrapStripeFailure);
    if (latest?.status === "complete") {
      const completedSubscription = stripeExpandableId(latest.subscription);
      if (
        !completedSubscription ||
        completedSubscription !== user.billing?.stripeSubscriptionId
      ) {
        throw new BillingHttpError(Status.CONFLICT, ALREADY_SUBSCRIBED);
      }
    }
    if (latest?.status === "open") {
      if (latest.metadata?.["compassCheckoutVariant"] === variant) {
        return checkoutResponse(latest);
      }
      // A different plan or promotion replaces the previous form. If it
      // completed while we were switching, Stripe rejects the expiration.
      await this.stripe
        .expireCheckoutSession(latest.id)
        .catch(wrapStripeFailure);
    }
    // Only synthetic sessions get metadata for analytics exclusion.
    const syntheticAnalyticsAccount = isPosthogSyntheticAccount(
      user.email,
      user.isSynthetic,
    );

    const session = await this.stripe
      .createCheckoutSession(
        {
          mode: "subscription",
          customer: customerId,
          client_reference_id: userId,
          line_items: [{ price: priceId, quantity: 1 }],
          ...(discounts ? { discounts } : { allow_promotion_codes: true }),
          metadata: {
            compassCheckoutVariant: variant,
            ...(syntheticAnalyticsAccount
              ? syntheticCheckoutSessionMetadata()
              : {}),
          },
          // Real checkout always collects a card. Synthetic prod journey uses a
          // 100% discount and `if_required` so live Stripe never sees test cards.
          payment_method_collection: syntheticJourneyCheckout
            ? "if_required"
            : "always",
          // Stripe Tax is a create-param, not a Dashboard toggle. Real checkout
          // passes an existing `customer`, so address collection and
          // `customer_update` go with `automatic_tax`. Synthetic prod journey is
          // fully discounted: skip tax and address so embedded Checkout can
          // complete without a card on live Stripe.
          ...(syntheticJourneyCheckout
            ? {}
            : {
                automatic_tax: { enabled: true },
                customer_update: { address: "auto" },
                billing_address_collection: "required" as const,
              }),
          ...checkoutReturnParams(),
          subscription_data: {
            ...trialFields,
            metadata: { compassUserId: userId },
          },
        },
        // Competing requests for different plans share a key until Stripe
        // records a session. Only one can create a successor to that session.
        {
          idempotencyKey: `${CHECKOUT_IDEMPOTENCY_PREFIX}-${userId}-${latest?.id ?? "first"}`,
        },
      )
      .catch(wrapStripeFailure);

    return checkoutResponse(session);
  };

  private async checkoutPriceId(
    plan: BillingCheckoutRequest["plan"],
  ): Promise<string> {
    const defaultPriceId = getStripePriceId();
    if (!plan) return defaultPriceId;

    const interval = plan === "annual" ? "year" : "month";
    const price = await this.stripe
      .retrievePrice(defaultPriceId)
      .catch(wrapStripeFailure);
    if (
      price.active &&
      price.recurring?.interval === interval &&
      price.recurring.interval_count === 1
    ) {
      return defaultPriceId;
    }

    const product = stripeExpandableId(price.product);
    if (product) {
      const prices = await this.stripe
        .listPrices({
          active: true,
          product,
          currency: price.currency,
          recurring: { interval, usage_type: "licensed" },
        })
        .catch(wrapStripeFailure);
      // Fail safely if the catalog has multiple candidates for this interval.
      const matching = prices.data.filter(
        (candidate) => candidate.recurring?.interval_count === 1,
      );
      if (!prices.has_more && matching.length === 1 && matching[0]) {
        return matching[0].id;
      }
    }
    throw new BillingHttpError(
      Status.BAD_REQUEST,
      "This plan is unavailable. Please choose another plan.",
    );
  }

  private async getCheckoutPromotion(
    code: string,
  ): Promise<Stripe.PromotionCode> {
    const { data } = await this.stripe
      .listPromotionCodes({ active: true, code, limit: 1 })
      .catch(wrapStripeFailure);
    const promotion = data[0];
    if (!promotion || promotion.customer || promotion.customer_account) {
      throw new BillingHttpError(
        Status.BAD_REQUEST,
        "This offer is unavailable or has ended.",
      );
    }
    return promotion;
  }

  /**
   * Ends a Stripe trial immediately, billing the card on file today. This is
   * the only way to convert early.
   *
   * The updated Subscription is written back through the webhook's
   * `applySubscription`, so the caller's next status read is already correct
   * and the trial badge clears without waiting for the webhook round trip.
   * The webhook still arrives and is a no-op by way of the
   * `lastStripeEventAt` guard.
   *
   * If the charge fails Stripe moves the subscription to `past_due`, which
   * stays writable and raises the dunning banner. The caller is told the
   * resulting status rather than a blanket success.
   *
   * A cancel scheduled at period end is cleared here: subscribing now and
   * cancelling at period end are contradictory instructions, and the one the
   * user just gave wins.
   */
  endTrialNow = async (userId: string): Promise<BillingStatusResponse> => {
    if (!isStripeConfigured(CONFIG)) {
      throw new Error("Stripe is not configured");
    }

    const _id = mongoService.objectId(userId);
    const user = await mongoService.user.findOne({ _id });
    if (!user) {
      throw new Error("User not found");
    }

    const subscriptionId = user.billing?.stripeSubscriptionId;
    if (!subscriptionId || user.billing?.subscriptionStatus !== "trialing") {
      throw new BillingHttpError(Status.CONFLICT, "No active trial to end.");
    }

    const subscription = await this.stripe
      .updateSubscription(
        subscriptionId,
        {
          trial_end: "now",
          proration_behavior: "none",
          cancel_at_period_end: false,
        },
        // v2 when cancel_at_period_end was added, same reason as the
        // checkout prefix: a param change must not replay as the old call.
        { idempotencyKey: `compass-end-trial-v2-${subscriptionId}` },
      )
      .catch(wrapStripeFailure);

    await applySubscription(userId, subscription, new Date());

    return billingService.getStatus(userId);
  };

  getSubscriptionSummary = async (
    userId: string,
  ): Promise<BillingSubscriptionResponse> => {
    const _id = mongoService.objectId(userId);
    const user = await mongoService.user.findOne({ _id });
    if (!user) {
      throw new Error("User not found");
    }

    const billing = user.billing;
    const mongo = {
      subscriptionStatus: billing?.subscriptionStatus ?? "none",
      currentPeriodEnd: billing?.currentPeriodEnd?.toISOString() ?? null,
      cancelAtPeriodEnd: billing?.cancelAtPeriodEnd === true,
      trialEndsAt: billing?.trialEndsAt?.toISOString() ?? null,
    };

    const subscriptionId = billing?.stripeSubscriptionId;
    if (!subscriptionId) {
      const catalogPrice = isStripeConfigured(CONFIG)
        ? await getCatalogPrice(this.stripe)
        : null;
      return {
        ...mongo,
        price: catalogPrice ?? null,
        paymentMethod: null,
        invoices: [],
      };
    }

    if (!isStripeConfigured(CONFIG)) {
      throw new Error("Stripe is not configured");
    }

    const subscription = await this.stripe
      .retrieveSubscription(subscriptionId, {
        expand: ["default_payment_method"],
      })
      .catch(wrapStripeFailure);

    let paymentMethod = cardFromPaymentMethod(
      subscription.default_payment_method,
    );
    const customerId =
      stripeExpandableId(subscription.customer) ?? billing?.stripeCustomerId;
    if (!paymentMethod && customerId) {
      const customer = await this.stripe
        .retrieveCustomer(customerId, {
          expand: ["invoice_settings.default_payment_method"],
        })
        .catch(wrapStripeFailure);
      if (!("deleted" in customer && customer.deleted)) {
        paymentMethod = cardFromPaymentMethod(
          customer.invoice_settings.default_payment_method,
        );
      }
    }

    const invoices = customerId
      ? (
          await this.stripe
            .listInvoices({ customer: customerId, limit: 12 })
            .catch(wrapStripeFailure)
        ).data.flatMap((invoice) => {
          const mapped = mapInvoice(invoice);
          return mapped ? [mapped] : [];
        })
      : [];

    return {
      ...mongo,
      price: mapPrice(subscription),
      paymentMethod,
      invoices,
    };
  };

  setCancelAtPeriodEnd = async (
    userId: string,
    cancel: boolean,
  ): Promise<BillingStatusResponse> => {
    if (!isStripeConfigured(CONFIG)) {
      throw new Error("Stripe is not configured");
    }

    const _id = mongoService.objectId(userId);
    const user = await mongoService.user.findOne({ _id });
    if (!user) {
      throw new Error("User not found");
    }

    const status = user.billing?.subscriptionStatus;
    const subscriptionId = user.billing?.stripeSubscriptionId;
    const canUpdate =
      Boolean(subscriptionId) &&
      (status === "trialing" || status === "active" || status === "past_due");
    if (!subscriptionId || !canUpdate) {
      throw new BillingHttpError(
        Status.CONFLICT,
        "No active subscription to update.",
      );
    }

    const subscription = await this.stripe
      .updateSubscription(subscriptionId, { cancel_at_period_end: cancel })
      .catch(wrapStripeFailure);

    await applySubscription(userId, subscription, new Date());

    return billingService.getStatus(userId);
  };

  createPaymentMethodSession = async (
    userId: string,
    _options: BillingCheckoutRequest = {},
  ): Promise<BillingCheckoutResponse> => {
    if (!isStripeConfigured(CONFIG)) {
      throw new Error("Stripe is not configured");
    }

    const _id = mongoService.objectId(userId);
    const user = await mongoService.user.findOne({ _id });
    if (!user) {
      throw new Error("User not found");
    }

    const customerId = user.billing?.stripeCustomerId;
    if (!customerId) {
      throw new BillingHttpError(Status.CONFLICT, "No billing account yet.");
    }

    const session = await this.stripe
      .createCheckoutSession({
        mode: "setup",
        customer: customerId,
        allowed_payment_method_types: ["card"],
        client_reference_id: userId,
        setup_intent_data: { metadata: { compassUserId: userId } },
        ...checkoutReturnParams(),
      })
      .catch(wrapStripeFailure);

    return checkoutResponse(session);
  };
}

function isMissingStripeCustomer(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as {
    code?: unknown;
    message?: unknown;
    statusCode?: unknown;
  };
  return (
    candidate.code === "resource_missing" ||
    (candidate.statusCode === 404 &&
      typeof candidate.message === "string" &&
      candidate.message.startsWith("No such customer"))
  );
}

const cardFromPaymentMethod = (
  value: unknown,
): BillingSubscriptionResponse["paymentMethod"] => {
  if (typeof value !== "object" || value === null) return null;
  const card = (value as Stripe.PaymentMethod).card;
  if (!card?.brand || !card.last4) return null;
  return {
    brand: card.brand,
    last4: card.last4,
    expMonth: card.exp_month,
    expYear: card.exp_year,
  };
};

type BillingInterval = NonNullable<
  BillingSubscriptionResponse["price"]
>["interval"];

const isBillingInterval = (value: string): value is BillingInterval =>
  value === "day" || value === "week" || value === "month" || value === "year";

const mapStripePriceObject = (
  price: Stripe.Price | null | undefined,
): BillingSubscriptionResponse["price"] => {
  if (!price || typeof price === "string") return null;
  const amount = price.unit_amount;
  const interval = price.recurring?.interval;
  if (
    amount == null ||
    !price.currency ||
    !interval ||
    !isBillingInterval(interval)
  ) {
    return null;
  }
  return { amount, currency: price.currency, interval };
};

const mapPrice = (
  subscription: Stripe.Subscription,
): BillingSubscriptionResponse["price"] => {
  return mapStripePriceObject(subscription.items.data[0]?.price);
};

let cachedCatalogPrice: BillingSubscriptionResponse["price"] | null | undefined;

/** Clears the in-memory Stripe catalog price cache (tests only). */
export function resetCatalogPriceCacheForTests(): void {
  cachedCatalogPrice = undefined;
}

const getCatalogPrice = async (
  stripe: StripeBillingGateway,
): Promise<BillingSubscriptionResponse["price"] | null> => {
  if (cachedCatalogPrice !== undefined) {
    return cachedCatalogPrice;
  }
  try {
    const price = await stripe
      .retrievePrice(getStripePriceId())
      .catch(wrapStripeFailure);
    cachedCatalogPrice = mapStripePriceObject(price);
  } catch {
    cachedCatalogPrice = null;
  }
  return cachedCatalogPrice;
};

const mapInvoice = (
  invoice: Stripe.Invoice,
): BillingSubscriptionResponse["invoices"][number] | null => {
  if (!invoice.id) return null; // basil types leave Invoice.id optional
  return {
    id: invoice.id,
    createdAt: new Date(invoice.created * 1000).toISOString(),
    amountPaid: invoice.amount_paid,
    currency: invoice.currency,
    status: invoice.status ?? "unknown",
    hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
  };
};

export default new StripeService();
