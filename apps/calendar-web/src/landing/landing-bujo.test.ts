import { BILLING_PLAN } from "@core/constants/billing.constants";
import { formatBillingMoney } from "@web/billing/billing-display";
import { describe, expect, it } from "bun:test";

const BUJO_HTML = `${import.meta.dir}/bujo.html`;

describe("bujo landing page", () => {
  it("renders the approved H1 and major sections", async () => {
    const html = await Bun.file(BUJO_HTML).text();

    expect(html).toContain("<h1>Think in your BuJo. Schedule in Compass.</h1>");
    expect(html).toContain("You already have a calendar");
    expect(html).toContain("Built like your notebook");
    expect(html).toContain("You can feel it in your hands");
    expect(html).toContain("A Sunday review");
    expect(html).toContain("Annual Reflection");
    expect(html).toContain("How Compass compares");
    expect(html).toContain("Built by a Bullet Journalist");
    expect(html).toContain("Try a week in Compass.");
    expect(html).not.toContain("What people say");
  });

  it("ships SEO and social metadata for /for/bujo", async () => {
    const html = await Bun.file(BUJO_HTML).text();

    expect(html).toContain(
      "<title>Google Calendar Alternative for BuJo | Compass Calendar</title>",
    );
    expect(html).toContain(
      'rel="canonical" href="https://www.compasscalendar.com/for/bujo"',
    );
    expect(html).toContain(
      'property="og:image" content="https://www.compasscalendar.com/for/bujo/og.png"',
    );
    expect(html).toContain('"@type": "FAQPage"');
  });

  it("points CTAs at the bujo campaign like the homepage pattern", async () => {
    const html = await Bun.file(BUJO_HTML).text();

    expect(html).toContain(
      'href="/week?from=bujo&amp;utm_source=landing&amp;utm_campaign=bujo"',
    );
    expect(html).toContain(
      'href="/week?auth=signup&amp;utm_source=landing&amp;utm_campaign=bujo"',
    );
  });

  it("lazy-loads below-the-fold art", async () => {
    const html = await Bun.file(BUJO_HTML).text();
    const heroTag = html.match(/<img[^>]+hero\.svg[^>]*>/u)?.[0];

    expect(heroTag).toBeDefined();
    expect(heroTag).not.toContain('loading="lazy"');
    expect(heroTag).toContain('fetchpriority="high"');
    for (const asset of [
      "principles.svg",
      "tactile.svg",
      "annual.png",
      "sync.svg",
    ]) {
      const tag = html.match(new RegExp(`<img[^>]+${asset}[^>]*>`, "u"))?.[0];
      expect(tag).toBeDefined();
      expect(tag).toContain('loading="lazy"');
    }
  });

  it("quotes the monthly plan price and trial from billing constants", async () => {
    const html = await Bun.file(BUJO_HTML).text();
    const month = formatBillingMoney(
      BILLING_PLAN.DISPLAY_PRICE.amount,
      BILLING_PLAN.DISPLAY_PRICE.currency,
    );

    expect(html).toContain(`${month} a month`);
    expect(html).toContain(
      `after a ${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day trial`,
    );
  });
});
