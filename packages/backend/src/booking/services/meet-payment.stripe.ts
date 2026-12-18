import type Stripe from "stripe";

export const MEET_PAYMENT_KIND = "compass-meet-booking";
export const MEET_CHECKOUT_HOLD_SECONDS = 30 * 60;

/** Server-owned, immutable values from the checkout hold. Never use the
 * guest request or a Stripe redirect to decide which booking to fulfill. */
export interface MeetCheckoutExpectation {
  attemptId: string;
  stripeAccountId: string;
  sessionId: string;
  amountMinor: number;
  currency: string;
  livemode: boolean;
}

export type MeetCheckoutDisposition =
  | { kind: "ignore" }
  | { kind: "pending" }
  | { kind: "release" }
  | { kind: "paid"; paymentIntentId: string };

const matchesAttempt = (
  expected: MeetCheckoutExpectation,
  account: string | null | undefined,
  session: Stripe.Checkout.Session,
): boolean =>
  account === expected.stripeAccountId &&
  session.id === expected.sessionId &&
  session.client_reference_id === expected.attemptId &&
  session.metadata?.["kind"] === MEET_PAYMENT_KIND &&
  session.mode === "payment" &&
  session.amount_total === expected.amountMinor &&
  session.currency === expected.currency &&
  session.livemode === expected.livemode;

/** Accept only signature-verified Connect events. Async failure/expiry can
 * request release, but the caller must first reconcile current Stripe state
 * and use a compare-and-set so an old event cannot undo a paid booking. */
export function decideMeetCheckout(
  expected: MeetCheckoutExpectation,
  event: Stripe.Event,
): MeetCheckoutDisposition {
  if (event.livemode !== expected.livemode) return { kind: "ignore" };
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      break;
    default:
      return { kind: "ignore" };
  }
  const session = event.data.object;
  if (!matchesAttempt(expected, event.account, session)) {
    return { kind: "ignore" };
  }

  const intent = session.payment_intent;
  const paymentIntentId = typeof intent === "string" ? intent : intent?.id;
  if (
    session.status === "complete" &&
    session.payment_status === "paid" &&
    paymentIntentId &&
    (event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded")
  ) {
    return { kind: "paid", paymentIntentId };
  }
  if (
    session.payment_status === "unpaid" &&
    ((event.type === "checkout.session.expired" &&
      session.status === "expired") ||
      (event.type === "checkout.session.async_payment_failed" &&
        session.status === "complete"))
  ) {
    return { kind: "release" };
  }
  return { kind: "pending" };
}

interface MakeMeetCheckoutParams {
  attemptId: string;
  meetingLabel: string;
  amountMinor: number;
  currency: string;
  expiresAtSeconds: number;
  successUrl: string;
  cancelUrl: string;
}

/** Call on the host's connected Stripe account, not Compass's billing
 * account. The caller supplies URLs constructed from configured site origins. */
export function makeMeetCheckoutParams(
  input: MakeMeetCheckoutParams,
): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    client_reference_id: input.attemptId,
    integration_identifier: "compass-meet-booking-jcbrvlaw",
    metadata: { kind: MEET_PAYMENT_KIND },
    expires_at: input.expiresAtSeconds,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.currency,
          unit_amount: input.amountMinor,
          product_data: { name: input.meetingLabel },
        },
      },
    ],
  };
}

const merchantConfig = "configuration.merchant" as const;

/** Booking charges go directly to the host. This gateway does not touch
 * Compass subscriptions, use the platform as merchant, or collect a fee. */
export function createMeetStripeGateway(stripe: Stripe) {
  return {
    createHostAccount: (params: { ownerReference: string; country: string }) =>
      stripe.v2.core.accounts.create(
        {
          dashboard: "full",
          defaults: {
            responsibilities: {
              fees_collector: "stripe",
              losses_collector: "stripe",
            },
          },
          identity: { country: params.country },
          configuration: {
            merchant: { capabilities: { card_payments: { requested: true } } },
          },
          include: [merchantConfig],
        },
        { idempotencyKey: `meet-host:${params.ownerReference}` },
      ),
    async hostCanCharge(accountId: string): Promise<boolean> {
      const account = await stripe.v2.core.accounts.retrieve(accountId, {
        include: [merchantConfig],
      });
      return (
        !account.closed &&
        account.configuration?.merchant?.capabilities?.card_payments?.status ===
          "active"
      );
    },
    createHostOnboardingLink: (
      accountId: string,
      urls: { refresh: string; return: string },
    ) =>
      stripe.v2.core.accountLinks.create({
        account: accountId,
        use_case: {
          type: "account_onboarding",
          account_onboarding: {
            refresh_url: urls.refresh,
            return_url: urls.return,
          },
        },
      }),
    createCheckout: (accountId: string, input: MakeMeetCheckoutParams) =>
      stripe.checkout.sessions.create(makeMeetCheckoutParams(input), {
        stripeAccount: accountId,
        idempotencyKey: `meet-checkout:${input.attemptId}`,
      }),
    retrieveCheckout: (accountId: string, sessionId: string) =>
      stripe.checkout.sessions.retrieve(
        sessionId,
        {},
        {
          stripeAccount: accountId,
        },
      ),
    expireCheckout: (accountId: string, sessionId: string) =>
      stripe.checkout.sessions.expire(
        sessionId,
        {},
        {
          stripeAccount: accountId,
        },
      ),
    refundUnfulfilledBooking: (
      accountId: string,
      attemptId: string,
      paymentIntentId: string,
    ) =>
      stripe.refunds.create(
        { payment_intent: paymentIntentId },
        {
          stripeAccount: accountId,
          idempotencyKey: `meet-unfulfilled:${attemptId}`,
        },
      ),
    verifyConnectEvent: (raw: Buffer, signature: string, secret: string) =>
      stripe.webhooks.constructEventAsync(raw, signature, secret),
  };
}
