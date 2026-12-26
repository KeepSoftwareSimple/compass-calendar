import { inspectStagingAnnualPrice } from "./staging-courtesy-annual-price.js";
import {
  addMonths,
  requireTestKey,
} from "./staging-guarantee-billing-proof.js";
import assert from "node:assert/strict";
import test from "node:test";

test("rejects live, missing, malformed and non-test credentials before any Stripe call", () => {
  for (const key of [
    undefined,
    "",
    "sk_live_example",
    "rk_live_example",
    "pk_test_example",
    "sk_test_example\n",
    " sk_test_example",
  ]) {
    assert.throws(() => requireTestKey(key, "price_Example"));
  }
  assert.throws(() => requireTestKey("sk_test_example", "prod_Example"));
  assert.doesNotThrow(() => requireTestKey("sk_test_example", "price_Example"));
  assert.doesNotThrow(() => requireTestKey("rk_test_example", "price_Example"));
});
test("exact civil-month award bounds align on the original renewal date", () => {
  const start = Date.UTC(2026, 11, 1) / 1000;
  assert.equal(addMonths(start, 1), Date.UTC(2027, 0, 1) / 1000);
  assert.equal(addMonths(addMonths(start, 1), 12), Date.UTC(2028, 0, 1) / 1000);
  assert.equal(
    addMonths(addMonths(start, 12), 12),
    Date.UTC(2028, 11, 1) / 1000,
  );
  assert.throws(() => addMonths(start + 86400, 12));
});

const configured = {
  id: "price_test_fixture",
  livemode: false,
  active: true,
  product: "prod_test_fixture",
  currency: "usd",
  unit_amount: 799,
  recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
};
const annual = {
  ...configured,
  id: "price_test_annual",
  unit_amount: 7999,
  recurring: { ...configured.recurring, interval: "year" },
};
const noList = {
  async list() {
    assert.fail("unexpected catalog lookup");
  },
};

test("uses active one-year configured test price as checkout does", async () => {
  const result = await inspectStagingAnnualPrice(annual, noList);
  assert.equal(result.price, annual);
  assert.equal(result.diagnostics.source, "configured");
});

test("uses unique same-product annual test offering with exact checkout filters", async () => {
  const result = await inspectStagingAnnualPrice(configured, {
    async list(params) {
      assert.deepEqual(params, {
        active: true,
        product: configured.product,
        currency: configured.currency,
        recurring: { interval: "year", usage_type: "licensed" },
      });
      return { data: [annual], has_more: false };
    },
  });
  assert.equal(result.price, annual);
  assert.equal(result.diagnostics.eligibleAnnuals, 1);
  assert.deepEqual(result.diagnostics.annualAmounts, [7999]);
  assert.ok(!JSON.stringify(result.diagnostics).includes("price_test"));
});

test("fails closed on missing, duplicate, paged or live catalog candidates", async () => {
  for (const [data, has_more] of [
    [[], false],
    [[annual, { ...annual, id: "price_test_duplicate" }], false],
    [[annual], true],
    [[{ ...annual, livemode: true }], false],
  ]) {
    const result = await inspectStagingAnnualPrice(configured, {
      async list() {
        return { data, has_more };
      },
    });
    assert.equal(result.price, null);
  }
  await assert.rejects(
    inspectStagingAnnualPrice({ ...configured, livemode: true }, noList),
  );
});
