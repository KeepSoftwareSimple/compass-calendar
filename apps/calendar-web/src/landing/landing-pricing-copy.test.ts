import {
  BILLING_PLAN,
  type BillingDisplayPrice,
} from "@core/constants/billing.constants";
import { formatBillingMoney } from "@web/billing/billing-display";
import { describe, expect, it } from "bun:test";

/**
 * Homepage billed terms live in static HTML and a static script, copied into
 * the build verbatim, so they cannot import `BILLING_PLAN` the way every other
 * pricing surface does. These assertions are the seam instead: they read the
 * numbers back out of the copy and compare them to the owning constants, so
 * the homepage cannot advertise terms the product does not grant.
 *
 * Reword freely. Only the paid monthly price, the billing interval, and the
 * trial length are pinned. The free tier, competitor rows, and the annual
 * "$79.99" line are not: that yearly figure has no owner in `BILLING_PLAN`.
 *
 * Covers the desktop `pricing` command (#5412, restored after #5471) and the
 * visible plan section #5613 added to `index.html`.
 */
const DESKTOP_PATH = `${import.meta.dir}/desktop.js`;
const INDEX_PATH = `${import.meta.dir}/index.html`;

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

function displayPrice(): string {
  return formatBillingMoney(
    BILLING_PLAN.DISPLAY_PRICE.amount,
    BILLING_PLAN.DISPLAY_PRICE.currency,
  );
}

function intervalNamed(copy: string): boolean {
  const interval = BILLING_PLAN.DISPLAY_PRICE.interval;
  return (
    new RegExp(`\\b${interval}(?:ly|s)?\\b`, "iu").test(copy) ||
    copy.includes(`/${INTERVAL_SHORT[interval]}`)
  );
}

async function readHomepagePlanCopy(): Promise<string> {
  const html = await Bun.file(INDEX_PATH).text();
  const hero = html.match(/<p class="hero-plan">[\s\S]*?<\/p>/u)?.[0];
  const section = html.match(/<section class="plan"[\s\S]*?<\/section>/u)?.[0];
  if (!hero || !section || !/\$\d/u.test(`${hero}\n${section}`)) {
    throw new Error(
      "The homepage no longer quotes a plan price. Remove this test with the copy, or restore the plan section.",
    );
  }
  return `${hero}\n${section}`;
}

function requireGroup(copy: string, pattern: RegExp, label: string): string {
  const match = copy.match(pattern);
  const value = match?.groups?.value;
  if (!value) {
    throw new Error(
      `The homepage ${label} no longer quotes a Compass plan price`,
    );
  }
  return value;
}

describe("landing pricing copy", () => {
  it("quotes the price from the billing plan", async () => {
    const line = compassPlanLine(await readPricingCopy());
    const quoted = line.match(/\$\d+(?:\.\d{2})?/u);

    expect(quoted?.[0]).toBe(displayPrice());
  });

  it("names the billing interval from the billing plan", async () => {
    expect(intervalNamed(compassPlanLine(await readPricingCopy()))).toBe(true);
  });

  it("quotes the trial length from the billing plan", async () => {
    const quoted = (await readPricingCopy()).match(/(?<days>\d+)[-\s]day/iu);

    expect(quoted?.groups?.days).toBe(String(BILLING_PLAN.TRIAL_LENGTH_DAYS));
  });
});

describe("homepage plan pricing copy", () => {
  it("quotes the monthly price from the billing plan in the hero, card, and compare table", async () => {
    const copy = await readHomepagePlanCopy();
    const expected = displayPrice();

    expect(
      requireGroup(
        copy,
        /class="hero-plan"[\s\S]*?(?<value>\$\d+(?:\.\d{2})?)\//u,
        "hero",
      ),
    ).toBe(expected);
    expect(
      requireGroup(
        copy,
        /class="plan-price">(?<value>\$\d+(?:\.\d{2})?)<span class="plan-per">/u,
        "plan card",
      ),
    ).toBe(expected);
    expect(
      requireGroup(
        copy,
        /<th scope="row">Compass<\/th>\s*<td>(?<value>\$\d+(?:\.\d{2})?)<\/td>/u,
        "compare table",
      ),
    ).toBe(expected);
  });

  it("names the billing interval from the billing plan", async () => {
    const copy = await readHomepagePlanCopy();
    const hero = requireGroup(
      copy,
      /class="hero-plan"[\s\S]*?\$\d+(?:\.\d{2})?\/(?<value>\w+)/u,
      "hero interval",
    );
    const card = requireGroup(
      copy,
      /class="plan-per">\/(?<value>\w+)/u,
      "plan card interval",
    );

    expect(intervalNamed(`/${hero}`)).toBe(true);
    expect(intervalNamed(`/${card}`)).toBe(true);
  });

  it("quotes the trial length from the billing plan", async () => {
    const quoted = (await readHomepagePlanCopy()).match(
      /(?<days>\d+)[-\s]day/iu,
    );

    expect(quoted?.groups?.days).toBe(String(BILLING_PLAN.TRIAL_LENGTH_DAYS));
  });
});
