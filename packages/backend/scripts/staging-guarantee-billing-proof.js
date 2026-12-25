// One-time, sandbox-only billing mechanics proof. No Compass accounts or DB writes.
import Stripe from "stripe";
import { pathToFileURL } from "node:url";

export const check = (condition) => {
  if (!condition) throw Error("assertion failed");
};
export function requireTestKey(key, price) {
  check(typeof key === "string" && /^(sk|rk)_test_[A-Za-z0-9]+$/.test(key));
  check(typeof price === "string" && /^price_[A-Za-z0-9]+$/.test(price));
}
export function addMonths(seconds, months) {
  const date = new Date(seconds * 1000);
  check(date.getUTCDate() === 1);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1) / 1000;
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const marker = "compass-sandbox-guarantee-proof";
const meta = { compassQa: marker };
const name = "Compass QA disposable guarantee test";
const id = (x) => (typeof x === "string" ? x : x?.id);
const period = (sub) =>
  sub.items.data[0].current_period_end ?? sub.current_period_end;
const start = (sub) =>
  sub.items.data[0].current_period_start ?? sub.current_period_start;

async function run() {
  let phase = "test-mode credential guard";
  const key = process.env.STRIPE_TEST_KEY;
  const configuredPriceId = process.env.STRIPE_TEST_PRICE;
  requireTestKey(key, configuredPriceId);
  const stripe = new Stripe(key, { timeout: 15000, maxNetworkRetries: 1 });
  const deadline = Date.now() + 16 * 60 * 1000;
  const clocks = [],
    prices = [],
    coupons = [];
  let product;
  let failure = false;
  const now = new Date();
  const t0 = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000;
  try {
    const configured = await stripe.prices.retrieve(configuredPriceId);
    check(
      configured.livemode === false &&
        configured.recurring &&
        configured.active,
    );
    phase = "disposable test fixtures";
    product = await stripe.products.create({ name, metadata: meta });
    check(product.livemode === false);
    const monthly = await stripe.prices.create({
      product: product.id,
      currency: "usd",
      unit_amount: 799,
      recurring: { interval: "month" },
      metadata: meta,
    });
    prices.push(monthly.id);
    check(monthly.livemode === false);
    const annual = await stripe.prices.create({
      product: product.id,
      currency: "usd",
      unit_amount: 7999,
      recurring: { interval: "year" },
      metadata: meta,
    });
    prices.push(annual.id);
    check(annual.livemode === false);
    const once = await stripe.coupons.create({
      name,
      percent_off: 100,
      duration: "once",
      applies_to: { products: [product.id] },
      metadata: meta,
    });
    coupons.push(once.id);
    check(once.livemode === false);
    const award = await stripe.coupons.create({
      name,
      percent_off: 100,
      duration: "forever",
      applies_to: { products: [product.id] },
      metadata: meta,
    });
    coupons.push(award.id);
    check(award.livemode === false);
    async function createFixture(price, cancel) {
      const clock = await stripe.testHelpers.testClocks.create({
        frozen_time: t0,
        name,
      });
      clocks.push(clock.id);
      const customer = await stripe.customers.create({
        name,
        test_clock: clock.id,
        metadata: meta,
      });
      check(
        customer.livemode === false &&
          id(customer.test_clock) === clock.id &&
          !customer.invoice_settings.default_payment_method &&
          !customer.default_source,
      );
      // The initial paid-through interval is a zero-dollar simulation, never paid acquisition.
      const subscription = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price: price.id }],
        discounts: [{ coupon: once.id }],
        collection_method: "charge_automatically",
        cancel_at_period_end: cancel,
        payment_behavior: "error_if_incomplete",
        metadata: meta,
      });
      check(
        subscription.livemode === false &&
          subscription.status === "active" &&
          !subscription.default_payment_method &&
          !subscription.default_source &&
          subscription.cancel_at_period_end === cancel,
      );
      const invoice = await stripe.invoices.retrieve(
        id(subscription.latest_invoice),
      );
      check(
        invoice.livemode === false &&
          invoice.total === 0 &&
          invoice.amount_paid === 0,
      );
      return { clock, customer, subscription };
    }
    async function advance(clock, target) {
      check(Date.now() < deadline);
      let current = await stripe.testHelpers.testClocks.advance(clock.id, {
        frozen_time: target,
      });
      for (let i = 0; i < 60 && current.status === "advancing"; i++) {
        await wait(2000);
        check(Date.now() < deadline);
        current = await stripe.testHelpers.testClocks.retrieve(clock.id);
      }
      check(current.status === "ready" && current.frozen_time === target);
    }
    phase = "free annual courtesy, no card";
    const free = await createFixture(annual, true);
    check(period(free.subscription) === addMonths(t0, 12));
    await advance(free.clock, addMonths(t0, 12) + 60);
    const ended = await stripe.subscriptions.retrieve(free.subscription.id);
    check(ended.status === "canceled");
    const courtesyInvoices = await stripe.invoices.list({
      customer: free.customer.id,
      limit: 100,
    });
    check(
      courtesyInvoices.data.length === 1 &&
        courtesyInvoices.data[0].total === 0,
    );
    console.log(
      "courtesy: 12 months active with no card, zero invoice, canceled at period end",
    );
    for (const [label, price, interval] of [
      ["monthly", monthly, 1],
      ["annual", annual, 12],
    ]) {
      phase = `${label} future schedule`;
      const f = await createFixture(price, false);
      const boundary = period(f.subscription);
      check(
        start(f.subscription) === t0 && boundary === addMonths(t0, interval),
      );
      const end = addMonths(boundary, 12);
      const schedule = await stripe.subscriptionSchedules.create({
        from_subscription: f.subscription.id,
      });
      const first = schedule.phases[0];
      check(
        schedule.livemode === false &&
          first.start_date === t0 &&
          first.end_date === boundary,
      );
      // Keep ordinary plan and anchor. A final undiscounted phase consumes one cycle,
      // then releases; we preview the restored price, never advance into a nonzero bill.
      const updated = await stripe.subscriptionSchedules.update(schedule.id, {
        end_behavior: "release",
        proration_behavior: "none",
        phases: [
          {
            start_date: first.start_date,
            end_date: boundary,
            items: [{ price: price.id, quantity: 1 }],
            discounts: [{ coupon: once.id }],
            proration_behavior: "none",
          },
          {
            start_date: boundary,
            end_date: end,
            items: [{ price: price.id, quantity: 1 }],
            discounts: [{ coupon: award.id }],
            proration_behavior: "none",
          },
          {
            start_date: end,
            end_date: addMonths(end, interval),
            items: [{ price: price.id, quantity: 1 }],
            discounts: [],
            proration_behavior: "none",
          },
        ],
      });
      check(
        updated.livemode === false &&
          updated.phases[1].start_date === boundary &&
          updated.phases[1].end_date === end &&
          !updated.phases[2].discounts?.length,
      );
      const initial = await stripe.invoices.list({
        customer: f.customer.id,
        limit: 100,
      });
      check(
        initial.data.length === 1 &&
          initial.data.every(
            (invoice) => invoice.total === 0 && invoice.amount_paid === 0,
          ),
      );
      // Test clocks can advance at most two billing intervals at once.
      for (let i = 0; i < 12; i += interval) {
        await advance(f.clock, addMonths(boundary, i) + 7200);
      }
      const list = await stripe.invoices.list({
        customer: f.customer.id,
        limit: 100,
      });
      const expected = 1 + 12 / interval;
      check(
        list.data.length === expected &&
          list.data.every(
            (invoice) =>
              invoice.livemode === false &&
              invoice.total === 0 &&
              invoice.amount_paid === 0,
          ),
      );
      const sub = await stripe.subscriptions.retrieve(f.subscription.id);
      check(
        sub.status === "active" &&
          period(sub) === end &&
          sub.items.data[0].price.id === price.id &&
          !sub.cancel_at_period_end,
      );
      // The next full original price is a preview only; no nonzero invoice, test charge or card.
      const preview = await stripe.invoices.createPreview({
        subscription: sub.id,
      });
      check(
        preview.livemode === false &&
          preview.total === price.unit_amount &&
          preview.amount_due === price.unit_amount,
      );
      console.log(
        `${label}: ${12 / interval} zero renewal invoices, unchanged paid-through boundary/cadence, restored original price in preview only`,
      );
    }
  } catch (error) {
    failure = true;
    // Do not print Stripe messages/IDs/request metadata; only safe categorical type.
    console.error(
      `sandbox proof failed at ${phase}; type=${error instanceof Stripe.errors.StripeError ? error.type : "assertion"}`,
    );
  } finally {
    let cleanupFailed = false;
    for (const clock of clocks) {
      try {
        const deleted = await stripe.testHelpers.testClocks.del(clock);
        check(deleted.deleted);
      } catch {
        cleanupFailed = true;
      }
    }
    for (const coupon of coupons) {
      try {
        await stripe.coupons.del(coupon);
      } catch {
        cleanupFailed = true;
      }
    }
    for (const price of prices) {
      try {
        await stripe.prices.update(price, { active: false });
      } catch {
        cleanupFailed = true;
      }
    }
    if (product) {
      try {
        await stripe.products.update(product.id, { active: false });
      } catch {
        cleanupFailed = true;
      }
    }
    if (cleanupFailed) {
      console.error(
        "sandbox cleanup incomplete; inspect disposable QA-tagged objects only",
      );
      failure = true;
    } else
      console.log(
        "sandbox cleanup: clocks deleted, coupons deleted, prices and product archived",
      );
  }
  return !failure;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    process.exitCode = (await run()) ? 0 : 1;
  } catch {
    console.error("test-mode or configured-price guard failed");
    process.exitCode = 1;
  }
}
