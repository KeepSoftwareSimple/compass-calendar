// Hosted staging only: prove a real Stripe test subscription invoice reaches
// Compass via its normal signed platform webhook, not the Meetings Connect path.
import { chromium } from "@playwright/test";
import Stripe from "stripe";
import { check, requireTestKey } from "./staging-guarantee-billing-proof.js";
import { createHash, randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";

const origin = "https://staging.compasscalendar.com";
const webhook = `${origin}/api/billing/webhook/stripe`;
const marker = "compass-sandbox-positive-subscription";
const requiredEvents = [
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_succeeded",
];
const id = (x) => (typeof x === "string" ? x : x?.id);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hash = (value) => createHash("sha256").update(value).digest("hex");
const covers = (endpoint) =>
  Array.isArray(endpoint.enabled_events) &&
  requiredEvents.every(
    (event) =>
      endpoint.enabled_events.includes("*") ||
      endpoint.enabled_events.includes(event),
  );

export function assertStagingConfig(config, publishableKey, analyticsKey) {
  check(/^pk_test_[A-Za-z0-9]+$/.test(publishableKey ?? ""));
  check(config?.billing?.isConfigured === true);
  check(config.billing.publishableKey === publishableKey);
  check(typeof analyticsKey === "string" && analyticsKey.length > 0);
  check(config.posthog?.key === analyticsKey);
}

export function isMonthlyTestPrice(price) {
  return (
    price?.livemode === false &&
    price.active === true &&
    price.currency === "usd" &&
    price.unit_amount === 799 &&
    price.recurring?.interval === "month" &&
    price.recurring.interval_count === 1
  );
}

export function isStagingPlatformEndpoint(endpoint) {
  if (
    endpoint?.status !== "enabled" ||
    endpoint.livemode !== false ||
    !covers(endpoint)
  )
    return false;
  if (endpoint.type === "webhook_endpoint") {
    return (
      endpoint.webhook_endpoint?.url === webhook &&
      endpoint.event_payload === "snapshot" &&
      endpoint.events_from?.length === 1 &&
      endpoint.events_from[0] === "@self"
    );
  }
  return endpoint.url === webhook && endpoint.application === null;
}

export function isOwnedCustomer(customer, email, userId) {
  return (
    typeof userId === "string" &&
    userId.length > 0 &&
    typeof email === "string" &&
    email.endsWith("@compasscaltest.invalid") &&
    customer?.livemode === false &&
    !customer.deleted &&
    customer.email === email &&
    customer.metadata?.compassUserId === userId
  );
}

export function isOwnedSession(session, userId) {
  return (
    typeof userId === "string" &&
    userId.length > 0 &&
    session?.livemode === false &&
    session.mode === "subscription" &&
    session.client_reference_id === userId
  );
}

export function isExactPaidInvoiceEvent(event, invoice, customer) {
  return (
    event?.livemode === false &&
    event.type === "invoice.payment_succeeded" &&
    event.data?.object?.id === invoice.id &&
    id(event.data.object.customer) === customer.id &&
    event.data.object.amount_paid === 799 &&
    event.data.object.currency === "usd"
  );
}

export class StagingProofCheckError extends Error {
  constructor(checkId) {
    super(checkId);
    this.checkId = checkId;
    this.name = "StagingProofCheckError";
  }
}

export function stagingAssert(checkId, condition) {
  if (!condition) throw new StagingProofCheckError(checkId);
}

/** @param {unknown} clientSecret */
export function testCheckoutId(clientSecret) {
  // This is the only secret field read from the browser. Never log it.
  if (typeof clientSecret !== "string" || clientSecret.length === 0) {
    throw new StagingProofCheckError("checkout_client_secret_missing");
  }
  const marker = "_secret_";
  const at = clientSecret.indexOf(marker);
  if (at <= 0) {
    throw new StagingProofCheckError("checkout_client_secret_shape");
  }
  const sessionId = clientSecret.slice(0, at);
  if (sessionId.startsWith("cs_live_")) {
    throw new StagingProofCheckError("checkout_client_secret_livemode");
  }
  if (!/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) {
    throw new StagingProofCheckError("checkout_client_secret_shape");
  }
  if (clientSecret.length <= at + marker.length) {
    throw new StagingProofCheckError("checkout_client_secret_shape");
  }
  return sessionId;
}

export function isCheckoutLineItemPrice(lineItem, priceId) {
  return id(lineItem?.price) === priceId;
}

async function run() {
  const key = process.env.STRIPE_TEST_KEY;
  const priceId = process.env.STRIPE_TEST_PRICE;
  const publishableKey = process.env.STRIPE_TEST_PUBLISHABLE_KEY;
  const analyticsKey = process.env.STAGING_POSTHOG_KEY;
  const email = `agent.invoice.${randomUUID()}@compasscaltest.invalid`;
  const password = `Qa-${randomUUID()}-Aa1!`;
  let phase = "read-only staging guards";
  let stripe, browser, page, userId, customer, session, invoice;
  let attemptedSignup = false,
    attemptedCheckout = false,
    failed = false;
  async function api(path, method = "GET", body) {
    check(
      page && new URL(page.url()).origin === origin && path.startsWith("/api/"),
    );
    return page.evaluate(
      async ({ path, method, body }) => {
        const response = await fetch(path, {
          method,
          credentials: "include",
          ...(body === undefined
            ? {}
            : {
                headers: { "content-type": "application/json" },
                body: JSON.stringify(body),
              }),
        });
        return {
          status: response.status,
          data: await response.json().catch(() => null),
        };
      },
      { path, method, body },
    );
  }
  async function until(read, accept, iterations = 36) {
    for (let i = 0; i < iterations; i++) {
      const data = await read();
      if (accept(data)) return data;
      await sleep(2500);
    }
    throw Error("bounded wait did not settle");
  }
  async function ownedProfile() {
    const profile = await api("/api/user/profile");
    return profile.status === 200 &&
      profile.data?.email === email &&
      /^[a-f0-9]{24}$/.test(profile.data?.userId ?? "")
      ? profile.data
      : null;
  }
  try {
    phase = "test-mode secret and configured price guard";
    requireTestKey(key, priceId);
    phase = "staging reserved-recipient allowlist guard";
    const allowlist = (process.env.STAGING_EMAIL_ALLOWLIST ?? "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    check(allowlist.length > 0 && !allowlist.includes(email));
    phase = "published staging test Stripe and analytics configuration guard";
    const config = await fetch(`${origin}/api/config`, {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    check(config.ok && new URL(config.url).origin === origin);
    assertStagingConfig(await config.json(), publishableKey, analyticsKey);
    phase = "canonical active monthly Stripe sandbox price guard";
    stripe = new Stripe(key, { timeout: 15000, maxNetworkRetries: 1 });
    check(isMonthlyTestPrice(await stripe.prices.retrieve(priceId)));

    phase = "existing signed staging platform webhook guard";
    const legacy = await stripe.webhookEndpoints.list({ limit: 100 });
    check(!legacy.has_more);
    let eligible = legacy.data.filter(isStagingPlatformEndpoint);
    if (!eligible.length) {
      const destinations = await stripe.v2.core.eventDestinations
        .list({ limit: 100, include: ["webhook_endpoint.url"] })
        .autoPagingToArray({ limit: 101 });
      check(destinations.length < 101);
      eligible = destinations.filter(isStagingPlatformEndpoint);
    }
    check(eligible.length === 1);
    console.log(
      "verified exact existing test-mode platform webhook, canonical $7.99 monthly price and published staging config",
    );

    phase = "disposable staging signup";
    browser = await chromium.launch({ headless: true });
    page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    // No browser write goes to production or to any provider. Stripe test
    // operations below are explicit SDK calls; browser analytics are blocked.
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    );
    await page.addInitScript(() => {
      localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
      localStorage.setItem(
        "compass.onboarding.has-seen-shortcut-showcase",
        "true",
      );
    });
    await page.goto(`${origin}/week?auth=signup`, {
      waitUntil: "domcontentloaded",
    });
    check(new URL(page.url()).origin === origin);
    await page.getByLabel("Name").fill("Invoice QA", { timeout: 30000 });
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await sleep(3500);
    const signup = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === "/api/signup",
      { timeout: 30000 },
    );
    attemptedSignup = true;
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    check((await signup).ok());
    const profile = await until(ownedProfile, Boolean);
    userId = profile.userId;
    check(profile.isSynthetic !== true);
    const before = await api("/api/billing/subscription");
    check(
      before.status === 200 &&
        before.data?.subscriptionStatus !== "active" &&
        before.data?.invoices?.length === 0 &&
        before.data?.paymentMethod === null,
    );

    phase = "real Compass checkout customer mapping (no payment)";
    // Use the normal authenticated app route so invoice delivery cannot race
    // with a missing customer→Compass mapping. No charge can occur on creating
    // this checkout; its test session is expired before direct Billing proof.
    attemptedCheckout = true;
    const checkout = await api("/api/billing/checkout/session", "POST", {
      plan: "monthly",
    });
    stagingAssert("checkout_http_ok", checkout.status === 200);
    session = await stripe.checkout.sessions.retrieve(
      testCheckoutId(checkout.data?.clientSecret),
    );
    stagingAssert(
      "checkout_session_owned_open",
      isOwnedSession(session, userId) && session.status === "open",
    );
    const items = await stripe.checkout.sessions.listLineItems(session.id, {
      limit: 2,
    });
    stagingAssert("checkout_line_item_count", !items.has_more);
    stagingAssert(
      "checkout_line_item_single",
      items.data.length === 1 &&
        isCheckoutLineItemPrice(items.data[0], priceId),
    );
    customer = await stripe.customers.retrieve(id(session.customer));
    stagingAssert(
      "checkout_customer_owned",
      isOwnedCustomer(customer, email, userId),
    );
    stagingAssert(
      "checkout_customer_no_payment_method",
      !customer.invoice_settings.default_payment_method &&
        !customer.default_source,
    );
    const expired = await stripe.checkout.sessions.expire(session.id);
    stagingAssert(
      "checkout_session_expired",
      expired.livemode === false && expired.status === "expired",
    );
    session = expired;

    phase = "one positive sandbox subscription invoice (no real funds)";
    // Stripe's built-in test PaymentMethod, never real card data. No discounts,
    // no trial, no automatic renewal, and no tax configuration changes.
    const pm = await stripe.paymentMethods.attach("pm_card_visa", {
      customer: customer.id,
    });
    check(
      pm.livemode === false &&
        id(pm.customer) === customer.id &&
        pm.type === "card",
    );
    const eventWindowStart = Math.floor(Date.now() / 1000) - 10;
    const subscription = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: priceId }],
      default_payment_method: pm.id,
      cancel_at_period_end: true,
      collection_method: "charge_automatically",
      payment_behavior: "error_if_incomplete",
      metadata: { compassQa: marker, compassUserId: userId },
    });
    check(
      subscription.livemode === false &&
        subscription.status === "active" &&
        subscription.cancel_at_period_end === true &&
        id(subscription.customer) === customer.id,
    );
    invoice = await stripe.invoices.retrieve(id(subscription.latest_invoice));
    check(
      invoice.livemode === false &&
        invoice.status === "paid" &&
        invoice.amount_paid === 799 &&
        invoice.total === 799 &&
        invoice.currency === "usd" &&
        id(invoice.customer) === customer.id,
    );

    // Hashes permit exact independent PostHog verification even if account
    // reconciliation fails; this line alone does not prove ingestion.
    console.log(
      `positive sandbox invoice: value=7.99 currency=usd user_sha256=${hash(userId)} invoice_sha256=${hash(invoice.id)}`,
    );
    phase = "exact positive test invoice event delivery";
    // Subscription-created and invoice-paid are independently dispatched.
    // Do not delete the fixture merely because its subscription became active.
    // The matching Stripe event must settle before cleanup. No event replay.
    const invoiceEvent = await until(async () => {
      const events = await stripe.events.list({
        type: "invoice.payment_succeeded",
        created: { gte: eventWindowStart },
        limit: 100,
      });
      check(!events.has_more);
      const matching = events.data.filter((event) =>
        isExactPaidInvoiceEvent(event, invoice, customer),
      );
      check(matching.length <= 1);
      return matching[0] ?? null;
    }, Boolean);
    await until(
      () => stripe.events.retrieve(invoiceEvent.id),
      (event) =>
        isExactPaidInvoiceEvent(event, invoice, customer) &&
        event.pending_webhooks === 0,
    );
    console.log(
      "exact positive test invoice event has no pending Stripe webhook deliveries; PostHog readback required",
    );
    phase = "actual signed staging webhook account readback";
    await until(
      async () => {
        const status = await api("/api/billing/status");
        const details = await api("/api/billing/subscription");
        return { status, details };
      },
      ({ status, details }) =>
        status.status === 200 &&
        details.status === 200 &&
        status.data?.subscriptionStatus === "active" &&
        status.data.cancelAtPeriodEnd === true &&
        details.data?.subscriptionStatus === "active" &&
        details.data.cancelAtPeriodEnd === true &&
        details.data.invoices?.length === 1 &&
        details.data.invoices[0].id === invoice.id &&
        details.data.invoices[0].amountPaid === 799 &&
        details.data.invoices[0].currency === "usd",
    );
    console.log(
      "signed Stripe lifecycle observed in own staging account; PostHog ingestion requires exact independent readback",
    );
  } catch (error) {
    // Never output provider errors, request config, client secrets or card info.
    failed = true;
    const checkId =
      error instanceof StagingProofCheckError ? error.checkId : undefined;
    const type =
      error instanceof Stripe.errors.StripeError
        ? error.type
        : error?.message === "bounded wait did not settle"
          ? "timeout"
          : "assertion";
    const checkSuffix = checkId ? `; check=${checkId}` : "";
    console.error(
      `staging acceptance stopped at ${phase}; type=${type}${checkSuffix}`,
    );
  } finally {
    let cleanupFailed = false;
    let ownershipUncertain = false;
    if (stripe && attemptedCheckout && userId && !customer) {
      try {
        // A failed checkout may have created its mapped customer before
        // returning a session. Only recover the unique exact disposable record.
        const matches = await stripe.customers.list({ email, limit: 2 });
        check(!matches.has_more && matches.data.length <= 1);
        if (matches.data.length) {
          check(isOwnedCustomer(matches.data[0], email, userId));
          customer = matches.data[0];
        }
      } catch {
        ownershipUncertain = true;
        cleanupFailed = true;
      }
    }
    if (
      stripe &&
      userId &&
      isOwnedSession(session, userId) &&
      session.status === "open"
    ) {
      try {
        check(
          (await stripe.checkout.sessions.expire(session.id)).status ===
            "expired",
        );
      } catch {
        cleanupFailed = true;
      }
    }
    if (
      stripe &&
      customer &&
      userId &&
      isOwnedCustomer(customer, email, userId)
    ) {
      try {
        // Delete the sandbox fixture (ends any subscription; financial test
        // history remains in Stripe). This also prevents future renewals.
        check((await stripe.customers.del(customer.id)).deleted);
      } catch {
        // The own-account deletion endpoint can retry this exact deletion;
        // final Stripe readback below decides whether cleanup succeeded.
      }
    }
    if (attemptedSignup && page) {
      try {
        let profile = await ownedProfile();
        if (!profile) {
          await page.goto(`${origin}/week?auth=login`, {
            waitUntil: "domcontentloaded",
          });
          await page.getByLabel("Email").fill(email, { timeout: 15000 });
          await page.getByLabel("Password").fill(password);
          await page
            .getByRole("button", { name: "Log in", exact: true })
            .click();
          profile = await until(ownedProfile, Boolean, 12);
        }
        check(
          profile?.email === email && (!userId || profile.userId === userId),
        );
        // Do not route deletion through a suspicious or mismatched mapped
        // Stripe record. An unresolvable, partial checkout needs inspection.
        check(!customer || isOwnedCustomer(customer, email, userId));
        check(!session || isOwnedSession(session, userId));
        check(!ownershipUncertain);
        const deleted = await api("/api/user", "DELETE");
        check(deleted.status === 200);
        const after = await api("/api/user/profile");
        check(after.status === 401 || after.status === 404);
        console.log(
          "cleanup: exact disposable Compass account deleted through its own API",
        );
      } catch {
        cleanupFailed = true;
      }
    }
    if (
      stripe &&
      customer &&
      userId &&
      isOwnedCustomer(customer, email, userId)
    ) {
      try {
        check((await stripe.customers.retrieve(customer.id)).deleted);
        console.log(
          "cleanup: exact test Stripe customer deleted; no subscription renewal possible",
        );
      } catch {
        cleanupFailed = true;
      }
    }
    if (browser)
      await browser.close().catch(() => {
        cleanupFailed = true;
      });
    if (cleanupFailed) {
      console.error(
        "staging cleanup not fully confirmed; inspect only the disposable fixture",
      );
      failed = true;
    }
  }
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await run();
