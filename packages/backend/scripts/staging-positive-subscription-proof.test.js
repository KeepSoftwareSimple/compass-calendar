import {
  assertStagingConfig,
  isCheckoutLineItemPrice,
  isExactPaidInvoiceEvent,
  isMonthlyTestPrice,
  isOwnedCustomer,
  isOwnedSession,
  isStagingPlatformEndpoint,
  StagingProofCheckError,
  testCheckoutId,
} from "./staging-positive-subscription-proof.js";
import { describe, expect, it } from "bun:test";

describe("positive subscription staging guard", () => {
  const config = {
    billing: { isConfigured: true, publishableKey: "pk_test_fake" },
    posthog: { key: "test-public-analytics" },
  };
  const price = {
    livemode: false,
    active: true,
    currency: "usd",
    unit_amount: 799,
    recurring: { interval: "month", interval_count: 1 },
  };
  const endpoint = {
    livemode: false,
    status: "enabled",
    enabled_events: ["*"],
    application: null,
    url: "https://staging.compasscalendar.com/api/billing/webhook/stripe",
  };
  const customer = {
    livemode: false,
    email: "invoice@compasscaltest.invalid",
    metadata: { compassUserId: "owned" },
  };
  it("requires the exact published test-mode and analytics configuration", () => {
    expect(() =>
      assertStagingConfig(config, "pk_test_fake", "test-public-analytics"),
    ).not.toThrow();
    expect(() =>
      assertStagingConfig(config, "pk_live_fake", "test-public-analytics"),
    ).toThrow();
    expect(() =>
      assertStagingConfig(config, "pk_test_other", "test-public-analytics"),
    ).toThrow();
    expect(() =>
      assertStagingConfig(config, "pk_test_fake", "other"),
    ).toThrow();
  });
  it("requires the active test-mode canonical positive monthly price", () => {
    expect(isMonthlyTestPrice(price)).toBe(true);
    expect(isMonthlyTestPrice({ ...price, livemode: true })).toBe(false);
    expect(isMonthlyTestPrice({ ...price, unit_amount: 0 })).toBe(false);
    expect(
      isMonthlyTestPrice({
        ...price,
        recurring: { interval: "year", interval_count: 1 },
      }),
    ).toBe(false);
  });
  it("accepts only exact platform test endpoints with signed event coverage", () => {
    expect(isStagingPlatformEndpoint(endpoint)).toBe(true);
    expect(isStagingPlatformEndpoint({ ...endpoint, livemode: true })).toBe(
      false,
    );
    expect(
      isStagingPlatformEndpoint({
        ...endpoint,
        enabled_events: ["customer.subscription.created"],
      }),
    ).toBe(false);
    expect(
      isStagingPlatformEndpoint({
        ...endpoint,
        url: "https://compasscalendar.com/api/billing/webhook/stripe",
      }),
    ).toBe(false);
    const modern = {
      ...endpoint,
      type: "webhook_endpoint",
      webhook_endpoint: { url: endpoint.url },
      event_payload: "snapshot",
      events_from: ["@self"],
    };
    expect(isStagingPlatformEndpoint(modern)).toBe(true);
    expect(
      isStagingPlatformEndpoint({ ...modern, events_from: ["@accounts"] }),
    ).toBe(false);
    expect(
      isStagingPlatformEndpoint({ ...modern, event_payload: "thin" }),
    ).toBe(false);
  });
  it("matches only the exact positive test invoice event", () => {
    const invoice = { id: "in_fixture" };
    const owner = { id: "cus_fixture" };
    const event = {
      livemode: false,
      type: "invoice.payment_succeeded",
      data: {
        object: {
          id: invoice.id,
          customer: owner.id,
          amount_paid: 799,
          currency: "usd",
        },
      },
    };
    expect(isExactPaidInvoiceEvent(event, invoice, owner)).toBe(true);
    expect(
      isExactPaidInvoiceEvent({ ...event, livemode: true }, invoice, owner),
    ).toBe(false);
    expect(isExactPaidInvoiceEvent(event, { id: "in_other" }, owner)).toBe(
      false,
    );
    expect(isExactPaidInvoiceEvent(event, invoice, { id: "cus_other" })).toBe(
      false,
    );
    expect(
      isExactPaidInvoiceEvent(
        { ...event, type: "invoice.payment_failed" },
        invoice,
        owner,
      ),
    ).toBe(false);
  });
  it("never accepts a live or unrelated customer or Checkout secret", () => {
    expect(isOwnedCustomer(customer, customer.email, "owned")).toBe(true);
    expect(isOwnedCustomer(customer, customer.email, "other")).toBe(false);
    expect(
      isOwnedCustomer({ ...customer, livemode: true }, customer.email, "owned"),
    ).toBe(false);
    expect(
      isOwnedSession(
        { livemode: false, mode: "subscription", client_reference_id: "owned" },
        "owned",
      ),
    ).toBe(true);
    expect(
      isOwnedSession(
        { livemode: false, mode: "subscription", client_reference_id: "other" },
        "owned",
      ),
    ).toBe(false);
    expect(
      isOwnedSession(
        { livemode: true, mode: "subscription", client_reference_id: "owned" },
        "owned",
      ),
    ).toBe(false);
    expect(testCheckoutId("cs_test_example_secret_example")).toBe(
      "cs_test_example",
    );
    expect(() => testCheckoutId("cs_live_example_secret_example")).toThrow(
      StagingProofCheckError,
    );
    expect(() => testCheckoutId("other")).toThrow(StagingProofCheckError);
    expect(() => testCheckoutId(undefined)).toThrow(StagingProofCheckError);
  });
  it("parses real-shaped embedded Checkout secrets without rejecting suffix characters", () => {
    const sessionId =
      "cs_test_a1kvgZUVmZjJgvu49dSFV3HmLzH282TFslODk23jTFrn1buLPnMLstt097";
    const clientSecret = `${sessionId}_secret_fidwbEhqYWAnPydgaGdgYWFgYScpJ2lkfGpwcVF8dWAnPyd2bGtiaWBabHFgaCcpJ3dgYWx3YGZxSmtGamh1aWBxbGprJz8nZGlyZHx2J3gl`;
    expect(testCheckoutId(clientSecret)).toBe(sessionId);
    expect(testCheckoutId("cs_test_example_secret_under_score_suffix")).toBe(
      "cs_test_example",
    );
  });
  it("matches checkout line items when Stripe returns an unexpanded price id", () => {
    const priceId = "price_monthly_fixture";
    expect(isCheckoutLineItemPrice({ price: priceId }, priceId)).toBe(true);
    expect(isCheckoutLineItemPrice({ price: { id: priceId } }, priceId)).toBe(
      true,
    );
    expect(isCheckoutLineItemPrice({ price: "price_other" }, priceId)).toBe(
      false,
    );
  });
});
