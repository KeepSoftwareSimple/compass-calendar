import { ensureStagingAnnualParity } from "./staging-courtesy-annual-price.js";
import assert from "node:assert/strict";
import test from "node:test";

const monthly = {
  id: "price_monthly",
  product: "prod_fixture",
  livemode: false,
  active: true,
  currency: "usd",
  unit_amount: 799,
  recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
};
const annual = {
  ...monthly,
  id: "price_annual",
  unit_amount: 7999,
  recurring: { ...monthly.recurring, interval: "year" },
};
const key = "sk_test_fixture";
function testCatalog(initial = [], opts = {}) {
  const writes = [];
  let catalog = [...initial];
  const api = {
    products: {
      async retrieve(id) {
        assert.equal(id, monthly.product);
        return { id, active: true, livemode: opts.liveProduct ?? false };
      },
    },
    prices: {
      async list(params) {
        assert.equal(params.product, monthly.product);
        assert.equal(params.active, true);
        assert.equal(params.recurring.interval, "year");
        return { data: catalog, has_more: opts.more ?? false };
      },
      async create(params, options) {
        writes.push({ params, options });
        catalog = [annual];
        return annual;
      },
      async retrieve(id) {
        assert.equal(id, annual.id);
        return opts.badReadback ? { ...annual, unit_amount: 100 } : annual;
      },
    },
  };
  return { api, writes };
}

test("creates one canonical licensed test price with stable idempotency", async () => {
  const { api, writes } = testCatalog();
  const result = await ensureStagingAnnualParity(key, monthly, api);
  assert.equal(result.created, true);
  assert.equal(result.price, annual);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].params, {
    product: monthly.product,
    currency: "usd",
    unit_amount: 7999,
    recurring: { interval: "year", interval_count: 1, usage_type: "licensed" },
  });
  assert.match(
    writes[0].options.idempotencyKey,
    /^compass-staging-pro-annual-/,
  );
  const rerun = await ensureStagingAnnualParity(key, monthly, api);
  assert.equal(rerun.created, false);
  assert.equal(writes.length, 1);
});

test("fails without catalog write for wrong mode, price, product or annual catalog", async () => {
  for (const [k, price, mock] of [
    ["sk_live_fixture", monthly, testCatalog()],
    [key, { ...monthly, livemode: true }, testCatalog()],
    [key, { ...monthly, unit_amount: 100 }, testCatalog()],
    [key, monthly, testCatalog([], { liveProduct: true })],
    [key, monthly, testCatalog([], { more: true })],
    [key, monthly, testCatalog([{ ...annual, unit_amount: 100 }])],
    [
      key,
      monthly,
      testCatalog([annual, { ...annual, id: "price_duplicate" }]),
    ],
  ]) {
    await assert.rejects(ensureStagingAnnualParity(k, price, mock.api));
    assert.equal(mock.writes.length, 0);
  }
});

test("fails closed on post-create mismatch rather than creating again", async () => {
  const { api, writes } = testCatalog([], { badReadback: true });
  await assert.rejects(ensureStagingAnnualParity(key, monthly, api));
  assert.equal(writes.length, 1);
});
