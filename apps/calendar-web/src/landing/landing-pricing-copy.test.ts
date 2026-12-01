import { BILLING_PLAN } from "@core/constants/billing.constants";
import { formatBillingMoney } from "@web/billing/billing-display";
import { describe, expect, it } from "bun:test";

/**
 * The landing story is plain ink prose, copied into the build verbatim, so it
 * cannot import `BILLING_PLAN` the way every other pricing surface does. These
 * assertions are the seam instead: they read the numbers back out of the copy
 * and compare them to the owning constants, so the homepage cannot advertise
 * terms the product does not grant.
 *
 * Reword the sentence freely. Only the price, the billing interval, and the
 * trial length are pinned.
 */
const STORY_PATH = `${import.meta.dir}/gamebook.story.js`;

async function readPricingLine(): Promise<string> {
  const story = await Bun.file(STORY_PATH).text();
  const line = story.split("\n").find((candidate) => /\$\d/u.test(candidate));
  if (!line) {
    throw new Error(
      "The landing story no longer quotes a price. Remove this test with the copy, or restore the pricing line.",
    );
  }
  return line;
}

describe("landing pricing copy", () => {
  it("quotes the price from the billing plan", async () => {
    const line = await readPricingLine();
    const expected = formatBillingMoney(
      BILLING_PLAN.DISPLAY_PRICE.amount,
      BILLING_PLAN.DISPLAY_PRICE.currency,
    );

    const quoted = line.match(/\$\d+(?:\.\d{2})?/u);

    expect(quoted?.[0]).toBe(expected);
  });

  it("names the billing interval from the billing plan", async () => {
    const line = await readPricingLine();
    const interval = BILLING_PLAN.DISPLAY_PRICE.interval;

    const names = new RegExp(`\\b${interval}(?:ly|s)?\\b`, "iu").test(line);

    expect(names).toBe(true);
  });

  it("quotes the trial length from the billing plan", async () => {
    const line = await readPricingLine();

    const quoted = line.match(/(?<days>\d+)[-\s]day/iu);

    expect(quoted?.groups?.days).toBe(String(BILLING_PLAN.TRIAL_LENGTH_DAYS));
  });
});
