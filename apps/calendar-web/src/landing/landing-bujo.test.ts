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
      'href="/week?auth=signup&amp;from=bujo&amp;utm_source=landing&amp;utm_campaign=bujo"',
    );
  });

  it("shows the masthead as a folder path where each parent links up a level", async () => {
    const html = await Bun.file(BUJO_HTML).text();
    const path = html.match(
      /<nav class="masthead-brand masthead-path"[\s\S]*?<\/nav>/u,
    )?.[0];

    expect(path).toBeDefined();
    expect(path).toMatch(/<a class="brand-name" href="\/"[\s\S]*COMPASS<\/a/u);
    expect(path).toContain('<a class="dim" href="/for">FOR</a>');
    expect(path).toContain('<span aria-current="page">BUJO</span>');
  });

  it("lazy-loads below-the-fold art", async () => {
    const html = await Bun.file(BUJO_HTML).text();
    const heroTag = html.match(/<img[^>]+hero\.png[^>]*>/u)?.[0];

    expect(heroTag).toBeDefined();
    expect(heroTag).not.toContain('loading="lazy"');
    expect(heroTag).toContain('fetchpriority="high"');
    for (const asset of [
      "principles.png",
      "tactile.png",
      "annual.png",
      "sync.png",
    ]) {
      const tag = html.match(new RegExp(`<img[^>]+${asset}[^>]*>`, "u"))?.[0];
      expect(tag).toBeDefined();
      expect(tag).toContain('loading="lazy"');
    }
  });

  it("keeps the approved figure captions and ships raster art with baked-in labels", async () => {
    const html = await Bun.file(BUJO_HTML).text();

    for (const caption of [
      "Calm, flexible, keyboard-first.",
      "A few of the keys. Ctrl instead of Cmd on Windows.",
      "Life view, drawn from memory: a dot for every week, a row for every year.",
      "Paper for thinking. Compass for time.",
    ]) {
      expect(html).toContain(`<figcaption>${caption}</figcaption>`);
    }
    // The SVG art labels use Permanent Marker, which an <img> cannot load, so
    // visitors would see a fallback font. The approved PNGs bake the labels in.
    expect(html).not.toMatch(/\/for\/bujo\/[a-z]+\.svg/u);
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
