// Hosted staging acceptance only; disposable reserved-domain Compass account.
// Real Stripe test webhook must reconcile the application; never write Mongo.

import { chromium } from "@playwright/test";
import Stripe from "stripe";
import {
  ensureStagingAnnualParity,
  getStagingAnnualParityGuardCode,
  inspectStagingAnnualPrice,
} from "./staging-courtesy-annual-price.js";
import {
  ensureStagingBillingEvents,
  getStagingWebhookGuardCode,
} from "./staging-courtesy-webhook-repair.js";
import {
  addMonths,
  check,
  requireTestKey,
} from "./staging-guarantee-billing-proof.js";
import { randomUUID } from "node:crypto";

const origin = "https://staging.compasscalendar.com";
const webhook = `${origin}/api/billing/webhook/stripe`;
const marker = "compass-sandbox-courtesy-entitlement";
const email = `agent.courtesy.${randomUUID()}@compasscaltest.invalid`;
const password = `Qa-${randomUUID()}-Aa1!`;
const metadata = { compassQa: marker };
const id = (x) => (typeof x === "string" ? x : x?.id);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let phase = "test-mode and no-external-email guard";
let browser, page, userId, clock, coupon, customer;
let attemptedSignup = false;
let failed = false;
const key = process.env.STRIPE_TEST_KEY;
const priceId = process.env.STRIPE_TEST_PRICE;
let stripe;

async function api(path, method = "GET") {
  check(
    page && new URL(page.url()).origin === origin && path.startsWith("/api/"),
  );
  return page.evaluate(
    async ({ path, method }) => {
      const response = await fetch(path, { method, credentials: "include" });
      return {
        status: response.status,
        data: await response.json().catch(() => null),
      };
    },
    { path, method },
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
async function getOwnedProfile() {
  const profile = await api("/api/user/profile");
  return profile.status === 200 &&
    profile.data?.email === email &&
    /^[a-f0-9]{24}$/.test(profile.data?.userId ?? "")
    ? profile.data
    : null;
}
try {
  requireTestKey(key, priceId);
  const allowlist = (process.env.STAGING_EMAIL_ALLOWLIST ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  // Staging's deployed email configuration uses this same protected env var;
  // the reserved domain also independently suppresses Resend confirmations.
  check(allowlist.length > 0 && !allowlist.includes(email));
  stripe = new Stripe(key, { timeout: 15000, maxNetworkRetries: 1 });
  const configured = await stripe.prices.retrieve(priceId);
  check(
    configured.livemode === false && configured.active && configured.recurring,
  );
  phase = "real staging platform webhook check";
  const requiredEvents = [
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "invoice.payment_succeeded",
  ];
  const coversEvents = (x) =>
    requiredEvents.every(
      (event) =>
        x.enabled_events.includes("*") || x.enabled_events.includes(event),
    );
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  const exact = endpoints.data.filter((x) => x.url === webhook);
  const enabledTest = exact.filter(
    (x) => x.status === "enabled" && x.livemode === false,
  );
  const v1 = enabledTest.find((x) => x.application === null && coversEvents(x));
  console.log(
    `legacy endpoint preflight: exact=${exact.length}, enabled-test=${enabledTest.length}, eligible=${Boolean(v1)}, more=${endpoints.has_more}`,
  );
  let v2;
  if (!v1) {
    try {
      // Modern Stripe event destinations redact URL unless explicitly included.
      // Do not inspect signing secrets, unrelated destinations or their URLs.
      const destinations = await stripe.v2.core.eventDestinations.list({
        limit: 100,
        include: ["webhook_endpoint.url"],
      });
      const same = destinations.data.filter(
        (x) =>
          x.type === "webhook_endpoint" && x.webhook_endpoint?.url === webhook,
      );
      const correctlyScoped = same.filter(
        (x) =>
          x.status === "enabled" &&
          x.livemode === false &&
          x.event_payload === "snapshot" &&
          x.events_from?.length === 1 &&
          x.events_from[0] === "@self",
      );
      v2 = correctlyScoped.find(coversEvents);
      console.log(
        `modern destination preflight: exact=${same.length}, enabled-test-self-snapshot=${correctlyScoped.length}, eligible=${Boolean(v2)}`,
      );
      if (!v2 && process.env.STAGING_PLATFORM_EVENT_REPAIR === "true") {
        // Never modify a live/connected-account endpoint or guess another URL.
        // The test price and exact modern snapshot scope are required first.
        check(!endpoints.has_more);
        phase = "exact staging platform snapshot event repair";
        v2 = await ensureStagingBillingEvents(
          key,
          stripe.v2.core.eventDestinations,
        );
        console.log(
          "staging-only event destination coverage verified; original scope and events preserved",
        );
      }
    } catch (error) {
      const guardCode = getStagingWebhookGuardCode(error);
      if (guardCode) console.log(`staging webhook guard stopped: ${guardCode}`);
      console.log(
        `modern destination preflight unavailable: type=${error instanceof Stripe.errors.StripeError ? error.type : "unsupported"}`,
      );
    }
  }
  check(v1 || v2);
  phase = "existing annual staging plan";
  const product = id(configured.product);
  const annualDiagnosis = await inspectStagingAnnualPrice(
    configured,
    stripe.prices,
  );
  console.log(
    `staging annual catalog diagnosis: ${JSON.stringify(annualDiagnosis.diagnostics)}`,
  );
  let annual = annualDiagnosis.price;
  if (process.env.STAGING_TEST_ANNUAL_REPAIR === "true") {
    phase = "exact staging test annual catalog parity";
    const parity = await ensureStagingAnnualParity(key, configured, stripe);
    annual = parity.price;
    console.log(
      `staging test $79.99 USD/year price verified; created=${parity.created}; canonical unique; same existing product`,
    );
  }
  check(annual && id(annual.product) === product);
  phase = "disposable staged account signup";
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  // Only staging application requests; block 3rd-party browser analytics and providers.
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
  await page.getByLabel("Name").fill("Courtesy QA", { timeout: 30000 });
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
  const response = await signup;
  check(response.ok());
  const profile = await until(getOwnedProfile, (x) => Boolean(x));
  userId = profile.userId;
  // No synthetic header: reserved domain is analytics synthetic, but billing must run normally.
  check(profile.isSynthetic !== true);
  const before = await api("/api/billing/status");
  const beforeSub = await api("/api/billing/subscription");
  check(
    before.status === 200 &&
      before.data?.isReadOnly === true &&
      beforeSub.status === 200 &&
      beforeSub.data?.invoices?.length === 0 &&
      beforeSub.data?.paymentMethod === null,
  );
  console.log(
    "staging disposable fixture initially read-only; no existing Stripe invoices/card",
  );
  phase = "sandbox courtesy record creation";
  const now = new Date();
  const initial = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000;
  const end = addMonths(initial, 12);
  clock = await stripe.testHelpers.testClocks.create({
    frozen_time: initial,
    name: marker,
  });
  customer = await stripe.customers.create({
    email,
    test_clock: clock.id,
    metadata: { ...metadata, compassUserId: userId },
  });
  check(
    customer.livemode === false &&
      id(customer.test_clock) === clock.id &&
      !customer.invoice_settings.default_payment_method,
  );
  coupon = await stripe.coupons.create({
    name: marker,
    percent_off: 100,
    duration: "once",
    applies_to: { products: [product] },
    metadata,
  });
  check(coupon.livemode === false);
  const sub = await stripe.subscriptions.create({
    customer: customer.id,
    items: [{ price: annual.id }],
    discounts: [{ coupon: coupon.id }],
    cancel_at_period_end: true,
    collection_method: "charge_automatically",
    payment_behavior: "error_if_incomplete",
    metadata: { ...metadata, compassUserId: userId },
  });
  check(
    sub.livemode === false &&
      sub.status === "active" &&
      sub.cancel_at_period_end === true &&
      !sub.default_payment_method,
  );
  const invoice = await stripe.invoices.retrieve(id(sub.latest_invoice));
  check(
    invoice.livemode === false &&
      invoice.total === 0 &&
      invoice.amount_paid === 0,
  );
  phase = "actual staging webhook account readback";
  await until(
    async () => {
      const status = await api("/api/billing/status");
      const details = await api("/api/billing/subscription");
      return { status: status.data, details: details.data };
    },
    ({ status, details }) =>
      status?.subscriptionStatus === "active" &&
      status.isReadOnly === false &&
      status.cancelAtPeriodEnd === true &&
      details?.subscriptionStatus === "active" &&
      details.cancelAtPeriodEnd === true &&
      Date.parse(details.currentPeriodEnd) === end * 1000 &&
      details.paymentMethod === null &&
      details.price?.interval === "year" &&
      details.invoices?.length === 1 &&
      details.invoices[0].id === invoice.id &&
      details.invoices[0].amountPaid === 0,
  );
  console.log(
    "normal Stripe webhook: same host transitioned read-only to active writable Pro; exact annual expiry, no renewal/card, one $0 invoice",
  );
  phase = "actual sandbox expiry and staging account readback";
  await stripe.testHelpers.testClocks.advance(clock.id, {
    frozen_time: end + 120,
  });
  await until(
    () => stripe.testHelpers.testClocks.retrieve(clock.id),
    (c) => c.status === "ready" && c.frozen_time === end + 120,
  );
  const expired = await stripe.subscriptions.retrieve(sub.id);
  check(expired.status === "canceled");
  const invoices = await stripe.invoices.list({
    customer: customer.id,
    limit: 100,
  });
  check(
    invoices.data.length === 1 &&
      invoices.data[0].total === 0 &&
      invoices.data[0].amount_paid === 0,
  );
  await until(
    async () => ({
      status: (await api("/api/billing/status")).data,
      details: (await api("/api/billing/subscription")).data,
    }),
    ({ status, details }) =>
      status?.subscriptionStatus === "canceled" &&
      status.isReadOnly === true &&
      details?.subscriptionStatus === "canceled" &&
      details.invoices?.every((x) => x.amountPaid === 0),
  );
  console.log(
    "expiration webhook: same host returned to read-only, no renewal invoice or positive payment; no real notification is claimed",
  );
} catch (error) {
  failed = true;
  const annualGuard = getStagingAnnualParityGuardCode(error);
  if (annualGuard) {
    console.error(`staging annual parity guard stopped: ${annualGuard}`);
  }
  console.error(
    `staging courtesy acceptance stopped at ${phase}; type=${error instanceof Stripe.errors.StripeError ? error.type : "assertion or timeout"}`,
  );
} finally {
  let cleanupFailed = false;
  // Remove the clock/customer first so account cleanup cannot be blocked by
  // a test-clock customer deletion; account deletion tolerates resource_missing.
  if (clock) {
    try {
      check((await stripe.testHelpers.testClocks.del(clock.id)).deleted);
    } catch {
      cleanupFailed = true;
    }
  }
  if (attemptedSignup && page) {
    try {
      let profile = await getOwnedProfile();
      if (!profile) {
        await page.goto(`${origin}/week?auth=login`, {
          waitUntil: "domcontentloaded",
        });
        await page.getByLabel("Email").fill(email, { timeout: 15000 });
        await page.getByLabel("Password").fill(password);
        await page.getByRole("button", { name: "Log in", exact: true }).click();
        profile = await until(getOwnedProfile, (x) => Boolean(x), 12);
      }
      // Exact own fixture only; never delete any other authenticated session.
      check(profile?.email === email && (!userId || profile.userId === userId));
      const deleted = await api("/api/user", "DELETE");
      check(deleted.status === 200);
      const after = await api("/api/user/profile");
      check(after.status === 401 || after.status === 404);
      console.log(
        "cleanup: exact disposable Compass account deleted via authenticated own-account endpoint",
      );
    } catch {
      cleanupFailed = true;
      console.error(
        "cleanup: account deletion not confirmed; inspect disposable staging fixture only",
      );
    }
  }
  if (coupon) {
    try {
      check((await stripe.coupons.del(coupon.id)).deleted);
    } catch {
      cleanupFailed = true;
    }
  }
  if (browser)
    await browser.close().catch(() => {
      cleanupFailed = true;
    });
  if (cleanupFailed) {
    failed = true;
    console.error("staging cleanup incomplete");
  } else if (clock || coupon)
    console.log("cleanup: sandbox clock and coupon deleted");
}
process.exitCode = failed ? 1 : 0;
