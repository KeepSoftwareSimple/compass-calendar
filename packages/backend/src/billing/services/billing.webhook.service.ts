import type Stripe from "stripe";
import { Logger } from "@core/logger/winston.logger";
import { isDuplicateKeyError } from "@core/util/mongo-duplicate-key.util";
import { billingAnalytics } from "@backend/billing/billing.analytics";
import {
  isStripeSubscriptionStatus,
  STRIPE_TO_COMPASS_STATUS,
} from "@backend/billing/billing.constants";
import { checkoutSessionPosthogSyntheticFlags } from "@backend/billing/checkout-session-synthetic.util";
import referralService from "@backend/billing/referral/referral.service";
import {
  type StripeBillingGateway,
  stripeBillingGateway,
} from "@backend/billing/services/stripe.client";
import { stripeExpandableId } from "@backend/billing/stripe-expandable-id.util";
import mongoService from "@backend/common/services/mongo.service";
import {
  billingConfirmationFor,
  enqueueBillingConfirmation,
} from "@backend/email/billing-confirmation";

const logger = Logger("app:billing.webhook");

const HANDLED_TYPES = new Set<Stripe.Event.Type>([
  "checkout.session.completed",
  "checkout.session.expired",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.trial_will_end",
  "invoice.payment_succeeded",
  "invoice.payment_failed",
]);

const toDate = (unixSeconds: number | null | undefined): Date | undefined =>
  typeof unixSeconds === "number" ? new Date(unixSeconds * 1000) : undefined;

/** First Stripe subscription Checkout: no subscription id on the row yet. */
const shouldEmitCheckoutCompleted = (
  billing: { stripeSubscriptionId?: string } | undefined,
): boolean => !billing?.stripeSubscriptionId;

async function captureCheckoutCompleted(
  userId: string,
  subscription: Stripe.Subscription,
  checkoutSessionId?: string,
): Promise<void> {
  await billingAnalytics.capture({
    event: "checkout_completed",
    userId,
    properties: {
      ...(checkoutSessionId ? { checkout_session_id: checkoutSessionId } : {}),
      subscription_status: subscription.status,
      trial: subscription.status === "trialing",
    },
  });
}

async function resolveSubscriptionForCheckoutSession(
  stripe: StripeBillingGateway,
  session: Stripe.Checkout.Session,
): Promise<{
  session: Stripe.Checkout.Session;
  subscription: Stripe.Subscription;
} | null> {
  let subscriptionId = stripeExpandableId(session.subscription);
  let resolvedSession = session;
  if (!subscriptionId) {
    resolvedSession = await stripe.retrieveCheckoutSession(session.id, {
      expand: ["subscription"],
    });
    subscriptionId = stripeExpandableId(resolvedSession.subscription);
  }
  if (!subscriptionId) {
    logger.warn("checkout.session.completed had no subscription id");
    return null;
  }
  const expanded = resolvedSession.subscription;
  if (typeof expanded === "object" && expanded !== null) {
    return {
      session: resolvedSession,
      subscription: expanded as Stripe.Subscription,
    };
  }
  const subscription = await stripe.retrieveSubscription(subscriptionId);
  return { session: resolvedSession, subscription };
}

/**
 * The single place Stripe subscription fields are mapped onto `billing.*`.
 * Exported because ending a trial early applies the Subscription that
 * `subscriptions.update` returns through this same path, so the caller sees
 * the new status immediately instead of waiting for the webhook to land.
 */
export async function applySubscription(
  userId: string,
  subscription: Stripe.Subscription,
  eventCreatedAt: Date,
): Promise<void> {
  if (!isStripeSubscriptionStatus(subscription.status)) {
    logger.warn(
      `Ignoring unmapped Stripe subscription status ${subscription.status}`,
    );
    return;
  }
  const status = STRIPE_TO_COMPASS_STATUS[subscription.status];

  const priceId = subscription.items.data[0]?.price?.id;
  const currentPeriodEnd = toDate(
    subscription.items.data[0]?.current_period_end ??
      (subscription as { current_period_end?: number }).current_period_end,
  );
  const trialEnd = toDate(subscription.trial_end ?? undefined);
  const trialStart = toDate(subscription.trial_start ?? undefined);

  const _id = mongoService.objectId(userId);
  const before = await mongoService.user.findOneAndUpdate(
    {
      _id,
      $or: [
        { "billing.lastStripeEventAt": { $lte: eventCreatedAt } },
        { "billing.lastStripeEventAt": { $exists: false } },
      ],
    },
    {
      $set: {
        "billing.subscriptionStatus": status,
        "billing.stripeCustomerId": stripeExpandableId(subscription.customer),
        "billing.stripeSubscriptionId": subscription.id,
        ...(priceId ? { "billing.stripePriceId": priceId } : {}),
        ...(currentPeriodEnd
          ? { "billing.currentPeriodEnd": currentPeriodEnd }
          : {}),
        "billing.cancelAtPeriodEnd": subscription.cancel_at_period_end,
        "billing.lastStripeEventAt": eventCreatedAt,
        ...(trialStart ? { "billing.trialStartedAt": trialStart } : {}),
        ...(trialEnd ? { "billing.trialEndsAt": trialEnd } : {}),
      },
    },
    { returnDocument: "before" },
  );
  if (!before) return;

  const confirmation = billingConfirmationFor(before.billing, {
    status,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
  });
  if (confirmation) {
    await enqueueBillingConfirmation(_id, confirmation).catch(
      (error: unknown) => {
        logger.error("Failed to enqueue billing confirmation email", error);
      },
    );
  }
}

async function findUserIdByStripeCustomerId(
  customerId: string | undefined,
): Promise<string | null> {
  if (!customerId) return null;
  const byCustomer = await mongoService.user.findOne({
    "billing.stripeCustomerId": customerId,
  });
  return byCustomer?._id.toString() ?? null;
}

async function findUserIdForSubscription(
  subscription: Stripe.Subscription,
  clientReferenceId?: string | null,
): Promise<string | null> {
  if (clientReferenceId) {
    return clientReferenceId;
  }

  const metadataUserId = subscription.metadata?.["compassUserId"];
  if (metadataUserId) return metadataUserId;

  const bySubscription = await mongoService.user.findOne({
    "billing.stripeSubscriptionId": subscription.id,
  });
  if (bySubscription) return bySubscription._id.toString();

  return findUserIdByStripeCustomerId(
    stripeExpandableId(subscription.customer),
  );
}

async function applySubscriptionAndMaybeCaptureCheckoutCompleted(
  userId: string,
  subscription: Stripe.Subscription,
  eventCreatedAt: Date,
  checkoutSessionId?: string,
): Promise<void> {
  const user = await mongoService.user.findOne({
    _id: mongoService.objectId(userId),
  });
  const shouldCapture = shouldEmitCheckoutCompleted(user?.billing);
  await applySubscription(userId, subscription, eventCreatedAt);
  if (shouldCapture) {
    await captureCheckoutCompleted(userId, subscription, checkoutSessionId);
  }
}

async function findUserIdForCheckoutSession(
  session: Pick<Stripe.Checkout.Session, "client_reference_id" | "customer">,
): Promise<string | null> {
  if (session.client_reference_id) return session.client_reference_id;
  return findUserIdByStripeCustomerId(stripeExpandableId(session.customer));
}

async function handleSetupCheckoutSession(
  stripe: StripeBillingGateway,
  session: Stripe.Checkout.Session,
  eventCreatedAt: Date,
): Promise<void> {
  const retrieved = await stripe.retrieveCheckoutSession(session.id, {
    expand: ["setup_intent"],
  });
  const setupIntent = retrieved.setup_intent;
  const paymentMethodId = stripeExpandableId(
    typeof setupIntent === "object" && setupIntent !== null
      ? setupIntent.payment_method
      : undefined,
  );
  if (!paymentMethodId) {
    throw new Error(
      `setup checkout ${session.id} had no SetupIntent payment method`,
    );
  }

  const customerId =
    stripeExpandableId(retrieved.customer) ??
    stripeExpandableId(session.customer);
  let userId: string | null =
    retrieved.client_reference_id ?? session.client_reference_id ?? null;
  if (!userId) {
    userId = await findUserIdByStripeCustomerId(customerId);
  }
  if (!userId) {
    logger.warn(`No Compass user for setup checkout session ${session.id}`);
    return;
  }

  const user = await mongoService.user.findOne({
    _id: mongoService.objectId(userId),
  });
  const resolvedCustomerId = customerId ?? user?.billing?.stripeCustomerId;
  if (!resolvedCustomerId) {
    logger.warn(`No Stripe customer for setup checkout session ${session.id}`);
    return;
  }

  await stripe.updateCustomer(resolvedCustomerId, {
    invoice_settings: { default_payment_method: paymentMethodId },
  });

  const subscriptionId = user?.billing?.stripeSubscriptionId;
  if (!subscriptionId) return;

  const subscription = await stripe.updateSubscription(subscriptionId, {
    default_payment_method: paymentMethodId,
  });
  await applySubscription(userId, subscription, eventCreatedAt);
}

async function handleEvent(
  event: Stripe.Event,
  stripe: StripeBillingGateway,
): Promise<void> {
  if (!HANDLED_TYPES.has(event.type)) return;

  const eventCreatedAt = toDate(event.created) ?? new Date();

  if (event.type === "invoice.payment_succeeded") {
    const invoice = event.data.object as Stripe.Invoice;
    const userId = await findUserIdByStripeCustomerId(
      stripeExpandableId(invoice.customer),
    );
    if (!userId) {
      logger.warn(
        `No Compass user for invoice.payment_succeeded ${invoice.id}`,
      );
      return;
    }
    await billingAnalytics.capture({
      event: "payment_succeeded",
      userId,
      properties: {
        invoice_id: invoice.id,
        amount_paid: invoice.amount_paid ?? 0,
        // Major units, so an ad platform destination can send it as the
        // conversion value without arithmetic.
        value: (invoice.amount_paid ?? 0) / 100,
        currency: invoice.currency ?? "unknown",
      },
    });
    // Throws on a Stripe failure so the webhook retry grants it later.
    await referralService.rewardForPaidInvoice(userId, invoice);
    return;
  }

  if (event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice;
    const userId = await findUserIdByStripeCustomerId(
      stripeExpandableId(invoice.customer),
    );
    if (!userId) {
      logger.warn(`No Compass user for invoice.payment_failed ${invoice.id}`);
      return;
    }
    await billingAnalytics.capture({
      event: "payment_failed",
      userId,
      properties: {
        invoice_id: invoice.id,
        amount_due: invoice.amount_due ?? 0,
        currency: invoice.currency ?? "unknown",
        attempt_count: invoice.attempt_count ?? 0,
      },
    });
    return;
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode === "setup") {
      await handleSetupCheckoutSession(stripe, session, eventCreatedAt);
      return;
    }
    const resolved = await resolveSubscriptionForCheckoutSession(
      stripe,
      session,
    );
    if (!resolved) return;
    const { session: resolvedSession, subscription } = resolved;
    const userId = await findUserIdForSubscription(
      subscription,
      resolvedSession.client_reference_id,
    );
    if (!userId) {
      logger.warn(
        `No Compass user for checkout session ${resolvedSession.id} (client_reference_id=${resolvedSession.client_reference_id})`,
      );
      return;
    }
    await applySubscriptionAndMaybeCaptureCheckoutCompleted(
      userId,
      subscription,
      eventCreatedAt,
      resolvedSession.id,
    );
    return;
  }

  // An expired session is the "reached Stripe and left" signal. Nothing to
  // write: billing stays awaiting_checkout and a new session can be opened.
  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode === "setup") return;
    const userId = await findUserIdForCheckoutSession(session);
    if (!userId) {
      logger.warn(`No Compass user for expired checkout session ${session.id}`);
      return;
    }
    await billingAnalytics.capture({
      event: "checkout_expired",
      userId,
      properties: {
        checkout_session_id: session.id,
        ...checkoutSessionPosthogSyntheticFlags(session),
      },
    });
    return;
  }

  const subscriptionId = stripeExpandableId(event.data.object);
  if (!subscriptionId) {
    logger.warn(`${event.type} had no subscription id`);
    return;
  }
  const subscription = await stripe.retrieveSubscription(subscriptionId);
  const userId = await findUserIdForSubscription(subscription);
  if (!userId) {
    logger.warn(
      `No Compass user for Stripe subscription ${subscriptionId} (${event.type})`,
    );
    return;
  }
  if (event.type === "customer.subscription.created") {
    await applySubscriptionAndMaybeCaptureCheckoutCompleted(
      userId,
      subscription,
      eventCreatedAt,
    );
    return;
  }
  await applySubscription(userId, subscription, eventCreatedAt);
  if (event.type === "customer.subscription.trial_will_end") {
    await billingAnalytics.capture({
      event: "trial_will_end",
      userId,
      properties: {
        trial_end: subscription.trial_end ?? 0,
        subscription_status: subscription.status,
      },
    });
  }
}

export async function processStripeEvent(
  event: Stripe.Event,
  stripe: StripeBillingGateway = stripeBillingGateway,
): Promise<void> {
  try {
    await mongoService.billingEvent.insertOne({
      _id: event.id,
      receivedAt: new Date(),
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return;
    }
    throw error;
  }

  try {
    await handleEvent(event, stripe);
  } catch (error) {
    await mongoService.billingEvent.deleteOne({ _id: event.id });
    throw error;
  }
}
