// Test-only hosted courtesy proof: mirror the app's checkout price selection.
// Normal catalog diagnosis is read-only; the separately authorized one-time
// parity repair below is restricted to the existing staging test Pro product.
import { createHash } from "node:crypto";

const productId = (price) =>
  typeof price.product === "string" ? price.product : price.product?.id;
const isAnnual = (price) =>
  price.livemode === false &&
  price.active &&
  price.recurring?.interval === "year" &&
  price.recurring.interval_count === 1 &&
  price.recurring.usage_type === "licensed";

export async function inspectStagingAnnualPrice(configured, prices) {
  if (
    configured.livemode !== false ||
    !configured.active ||
    !configured.recurring
  ) {
    throw Error("configured staging price is not active recurring test mode");
  }
  const diagnostics = {
    configuredInterval: configured.recurring.interval,
    configuredIntervalCount: configured.recurring.interval_count,
    configuredAmount: configured.unit_amount,
    currency: configured.currency,
  };
  // Match checkoutPriceId: the configured price is authoritative when it is
  // itself the active one-year offer; no ambiguous list selection is needed.
  if (isAnnual(configured)) {
    return {
      price: configured,
      diagnostics: { ...diagnostics, source: "configured" },
    };
  }
  const product = productId(configured);
  if (!product) throw Error("configured staging price has no product");
  const catalog = await prices.list({
    active: true,
    product,
    currency: configured.currency,
    recurring: { interval: "year", usage_type: "licensed" },
  });
  const annuals = catalog.data.filter(
    (price) =>
      isAnnual(price) &&
      productId(price) === product &&
      price.currency === configured.currency,
  );
  return {
    price:
      catalog.has_more === false && annuals.length === 1 ? annuals[0] : null,
    diagnostics: {
      ...diagnostics,
      source: "same-product-catalog",
      listed: catalog.data.length,
      hasMore: catalog.has_more ?? "unknown",
      eligibleAnnuals: annuals.length,
      annualAmounts: annuals.map((price) => price.unit_amount),
    },
  };
}

class StagingAnnualParityGuardError extends Error {
  constructor(code) {
    super("staging annual parity guard failed");
    this.code = code;
  }
}
export function getStagingAnnualParityGuardCode(error) {
  return error instanceof StagingAnnualParityGuardError ? error.code : null;
}
const guard = (condition, code) => {
  if (!condition) throw new StagingAnnualParityGuardError(code);
};
const exactAnnual = (price, product) =>
  isAnnual(price) &&
  productId(price) === product &&
  price.currency === "usd" &&
  price.unit_amount === 7999;

export async function ensureStagingAnnualParity(testKey, configured, api) {
  guard(
    typeof testKey === "string" && /^(sk|rk)_test_[A-Za-z0-9]+$/.test(testKey),
    "test-key",
  );
  guard(
    configured.livemode === false &&
      configured.active &&
      configured.currency === "usd" &&
      configured.unit_amount === 799 &&
      configured.recurring?.interval === "month" &&
      configured.recurring.interval_count === 1 &&
      configured.recurring.usage_type === "licensed",
    "configured-usd-monthly-pro",
  );
  const product = productId(configured);
  guard(
    typeof product === "string" && /^prod_[A-Za-z0-9_]+$/.test(product),
    "product-id",
  );
  const existingProduct = await api.products.retrieve(product);
  guard(
    existingProduct.id === product &&
      existingProduct.livemode === false &&
      existingProduct.active === true,
    "existing-active-test-product",
  );

  // Check all active annual prices on this product, not just the USD/registered
  // licensed subset. An unfamiliar existing price, ambiguity or paging stops
  // the operator; never archive or change another price.
  const annuals = await api.prices.list({
    active: true,
    product,
    recurring: { interval: "year" },
    limit: 100,
  });
  guard(annuals.has_more === false && annuals.data.length <= 1, "annual-list");
  let price = annuals.data[0];
  let created = false;
  if (price) {
    guard(exactAnnual(price, product), "existing-annual-price");
  } else {
    const idempotencyKey = `compass-staging-pro-annual-${createHash("sha256")
      .update(JSON.stringify([product, "usd", 7999, "year"]))
      .digest("hex")}`;
    price = await api.prices.create(
      {
        product,
        currency: "usd",
        unit_amount: 7999,
        recurring: {
          interval: "year",
          interval_count: 1,
          usage_type: "licensed",
        },
      },
      { idempotencyKey },
    );
    created = true;
    guard(exactAnnual(price, product), "created-annual-price");
  }
  guard(
    typeof price.id === "string" && /^price_[A-Za-z0-9_]+$/.test(price.id),
    "price-id",
  );
  const verified = await api.prices.retrieve(price.id);
  guard(
    verified.id === price.id && exactAnnual(verified, product),
    "price-readback",
  );
  const canonical = await inspectStagingAnnualPrice(configured, api.prices);
  guard(canonical.price?.id === verified.id, "canonical-annual-readback");
  return { price: verified, created };
}
