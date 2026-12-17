import {
  BILLING_PLAN,
  type BillingDisplayPrice,
} from "@core/constants/billing.constants";
import { formatBillingMoney } from "@web/billing/billing-display";
import { describe, expect, it } from "bun:test";

/**
 * The landing `pricing` command is plain prose in a static script,
 * copied into the build verbatim, so it cannot import `BILLING_PLAN` the way
 * every other pricing surface does. These assertions are the seam instead:
 * they read the numbers back out of the copy and compare them to the owning
 * constants, so the homepage cannot advertise terms the product does not
 * grant.
 *
 * Reword the block freely. Only the paid price, the billing interval, and
 * the trial length are pinned. Guest and self-host rows are not.
 *
 * This restores the 2026-12-01 pin (#5412) after #5434 deleted it because
 * the homepage no longer quoted a price. #5471 put the numbers back.
 */
const DESKTOP_PATH = `${import.meta.dir}/desktop.js`;

const INTERVAL_SHORT: Record<BillingDisplayPrice["interval"], string> = {
  day: "day",
  week: "wk",
  month: "mo",
  year: "yr",
};

async function readPricingCopy(): Promise<string> {
  const desktop = await Bun.file(DESKTOP_PATH).text();
  const block = desktop.match(/const PRICING = `([\s\S]*?)`;/u)?.[1];
  if (!block || !/\$\d/u.test(block)) {
    throw new Error(
      "The landing page no longer quotes a price. Remove this test with the copy, or restore the pricing command.",
    );
  }
  return block;
}

function compassPlanLine(pricing: string): string {
  const line = pricing
    .split("\n")
    .find((candidate) => /Compass(?: Pro)?\s+\$\d/u.test(candidate));
  if (!line) {
    throw new Error(
      "The landing pricing command no longer quotes a Compass plan price",
    );
  }
  return line;
}

describe("landing pricing copy", () => {
  it("quotes the price from the billing plan", async () => {
    const line = compassPlanLine(await readPricingCopy());
    const expected = formatBillingMoney(
      BILLING_PLAN.DISPLAY_PRICE.amount,
      BILLING_PLAN.DISPLAY_PRICE.currency,
    );

    const quoted = line.match(/\$\d+(?:\.\d{2})?/u);

    expect(quoted?.[0]).toBe(expected);
  });

  it("names the billing interval from the billing plan", async () => {
    const line = compassPlanLine(await readPricingCopy());
    const interval = BILLING_PLAN.DISPLAY_PRICE.interval;
    const named =
      new RegExp(`\\b${interval}(?:ly|s)?\\b`, "iu").test(line) ||
      line.includes(`/${INTERVAL_SHORT[interval]}`);

    expect(named).toBe(true);
  });

  it("quotes the trial length from the billing plan", async () => {
    const pricing = await readPricingCopy();
    const quoted = pricing.match(/(?<days>\d+)[-\s]day/iu);

    expect(quoted?.groups?.days).toBe(String(BILLING_PLAN.TRIAL_LENGTH_DAYS));
  });
});
