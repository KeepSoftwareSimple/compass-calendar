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
