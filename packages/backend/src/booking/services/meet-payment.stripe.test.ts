import Stripe from "stripe";
import { MeetHostOnboardingResponseSchema } from "@core/types/booking.contracts";
import {
  createMeetStripeGateway,
  decideMeetCheckout,
  MEET_PAYMENT_KIND,
  type MeetCheckoutExpectation,
  makeMeetCheckoutParams,
} from "@backend/booking/services/meet-payment.stripe";
import { describe, expect, spyOn, test } from "bun:test";

const expected: MeetCheckoutExpectation = {
  attemptId: "attempt",
  stripeAccountId: "acct_host",
  sessionId: "cs_test_session",
  amountMinor: 4000,
  currency: "usd",
  livemode: false,
};

const eventFor = (
  type: Stripe.Event.Type = "checkout.session.completed",
  changes: Partial<Stripe.Checkout.Session> = {},
  account = expected.stripeAccountId,
): Stripe.Event =>
  ({
    type,
    account,
    livemode: false,
    data: {
      object: {
        id: expected.sessionId,
        client_reference_id: expected.attemptId,
        mode: "payment",
        metadata: { kind: MEET_PAYMENT_KIND },
        payment_status: "paid",
        status: "complete",
        payment_intent: "pi_booking",
        amount_total: expected.amountMinor,
        currency: expected.currency,
        livemode: false,
        ...changes,
      },
    },
  }) as Stripe.Event;

describe("Meet Checkout", () => {
  test("builds a one-time Checkout with exactly one server-priced item", () => {
    const params = makeMeetCheckoutParams({
      attemptId: expected.attemptId,
      meetingLabel: "First lesson",
      amountMinor: expected.amountMinor,
      currency: expected.currency,
      paymentMethodConfiguration: "pmc_fixture",
      expiresAtSeconds: 2_000_000_000,
      successUrl: "https://example.com/meet/return",
      cancelUrl: "https://example.com/meet/host",
    });
    expect(params).toMatchObject({
      mode: "payment",
      adaptive_pricing: { enabled: false },
      payment_method_configuration: "pmc_fixture",
      client_reference_id: expected.attemptId,
      metadata: { kind: MEET_PAYMENT_KIND },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: 4000,
            product_data: { name: "First lesson" },
          },
        },
      ],
    });
    expect(params).not.toHaveProperty("payment_method_types");
    expect(params).not.toHaveProperty("allow_promotion_codes");
    expect(params).not.toHaveProperty("automatic_tax");
  });

  test("unlocks fulfillment on paid synchronous and asynchronous events", () => {
    for (const event of [
      eventFor(),
      eventFor("checkout.session.async_payment_succeeded"),
    ]) {
      expect(decideMeetCheckout(expected, event)).toEqual({
        kind: "paid",
        paymentIntentId: "pi_booking",
      });
    }
  });

  test("checkout completion alone does not allow a booking", () => {
    for (const changes of [
      { payment_status: "unpaid" },
      { payment_status: "no_payment_required" },
      { payment_intent: null },
      { status: "open" },
    ] satisfies Partial<Stripe.Checkout.Session>[]) {
      expect(
        decideMeetCheckout(expected, eventFor(undefined, changes)),
      ).toEqual({ kind: "pending" });
    }
  });

  test("rejects mismatches, unrelated payments, and subscription events", () => {
    for (const changes of [
      { id: "cs_unrelated" },
      { client_reference_id: "other-attempt" },
      { amount_total: 100 },
      { currency: "eur" },
      { livemode: true },
      { metadata: {} },
      { mode: "subscription" },
    ] satisfies Partial<Stripe.Checkout.Session>[]) {
      expect(
        decideMeetCheckout(expected, eventFor(undefined, changes)),
      ).toEqual({ kind: "ignore" });
    }
    expect(
      decideMeetCheckout(expected, eventFor(undefined, {}, "acct_other")),
    ).toEqual({ kind: "ignore" });
    expect(decideMeetCheckout(expected, eventFor("invoice.paid"))).toEqual({
      kind: "ignore",
    });
  });

  test("only a matching terminal unpaid session can signal hold release", () => {
    expect(
      decideMeetCheckout(
        expected,
        eventFor("checkout.session.expired", {
          status: "expired",
          payment_status: "unpaid",
        }),
      ),
    ).toEqual({ kind: "release" });
    expect(
      decideMeetCheckout(
        expected,
        eventFor("checkout.session.async_payment_failed", {
          payment_status: "unpaid",
        }),
      ),
    ).toEqual({ kind: "release" });
    expect(
      decideMeetCheckout(expected, eventFor("checkout.session.expired")),
    ).toEqual({ kind: "paid", paymentIntentId: "pi_booking" });
  });
});

test("verifies Stripe's signature before any webhook can affect a booking", async () => {
  const stripe = new Stripe("unused-test-key");
  const gateway = createMeetStripeGateway(stripe);
  const secret = "unit-test-webhook-signing-fixture";
  const payload = JSON.stringify(eventFor());
  const signature = await stripe.webhooks.generateTestHeaderStringAsync({
    payload,
    secret,
  });
  const verified = await gateway.verifyConnectEvent(
    Buffer.from(payload),
    signature,
    secret,
  );
  expect(decideMeetCheckout(expected, verified).kind).toBe("paid");
  await expect(
    gateway.verifyConnectEvent(
      Buffer.from(payload.replace("4000", "100")),
      signature,
      secret,
    ),
  ).rejects.toThrow();
});

test("only returns the onboarding URL from Stripe's expanded response", async () => {
  const stripe = new Stripe("unused-test-key");
  const gateway = createMeetStripeGateway(stripe);
  const url = "https://connect.stripe.com/setup/s/fixture";
  const urls = {
    refresh: "https://example.com/meetings",
    return: "https://example.com/meetings",
  };
  const link = spyOn(stripe.v2.core.accountLinks, "create");
  link.mockResolvedValue({
    object: "v2.core.account_link",
    account: "acct_host",
    url,
  } as Awaited<ReturnType<typeof stripe.v2.core.accountLinks.create>>);

  const response = await gateway.createHostOnboardingLink("acct_host", urls);
  expect(MeetHostOnboardingResponseSchema.parse(response)).toEqual({ url });
});
