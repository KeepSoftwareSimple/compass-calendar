import { BILLING_PLAN } from "@core/constants/billing.constants";
import { formatBillingMoney } from "@web/billing/billing-display";
import {
  PRODUCTS_CALENDAR_CTA,
  PRODUCTS_CALENDAR_DESCRIPTION,
  PRODUCTS_CALENDAR_HEADING,
  PRODUCTS_CANONICAL_URL,
  PRODUCTS_MEET_CTA,
  PRODUCTS_MEET_DESCRIPTION,
  PRODUCTS_MEET_HEADING,
  PRODUCTS_PAGE_TITLE,
  productsPlanNoteHtml,
  productsPlanNoteText,
} from "@web/landing/marketing/products.copy";
import { describe, expect, it } from "bun:test";

const PRODUCTS_HTML = `${import.meta.dir}/products.html`;

describe("products overview page source", () => {
  it("links both product tiles and quotes plan facts from billing constants", async () => {
    const html = await Bun.file(PRODUCTS_HTML).text();
    const month = formatBillingMoney(
      BILLING_PLAN.DISPLAY_PRICE.amount,
      BILLING_PLAN.DISPLAY_PRICE.currency,
    );

    expect(html).toContain(PRODUCTS_PAGE_TITLE);
    expect(html).toContain(PRODUCTS_CANONICAL_URL);
    expect(html).toContain(PRODUCTS_CALENDAR_HEADING);
    expect(html).toContain(PRODUCTS_CALENDAR_DESCRIPTION);
    expect(html).toContain(PRODUCTS_CALENDAR_CTA);
    expect(html).toContain(PRODUCTS_MEET_HEADING);
    expect(html).toContain(PRODUCTS_MEET_CTA);
    expect(html.replace(/\s+/g, " ")).toContain(
      PRODUCTS_MEET_DESCRIPTION.replace(/\s+/g, " "),
    );
    expect(html).toContain('href="/calendar"');
    expect(html).toContain('href="/meet"');
    expect(html).toContain("<!-- compass-marketing-masthead -->");
    expect(html).toContain("<!-- products-plan-note -->");
    expect(productsPlanNoteText()).toContain(
      "one free booking link with no card or trial",
    );
    expect(productsPlanNoteText()).toContain(`${month}/mo`);
    expect(productsPlanNoteText()).toContain(
      `${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day free trial`,
    );
    expect(productsPlanNoteHtml()).toContain("/pricing");
  });
});
