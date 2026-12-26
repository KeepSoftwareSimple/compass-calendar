// Test-only hosted courtesy proof: mirror the app's checkout price selection.
// Never create, archive or change a Stripe price while diagnosing this catalog.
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
