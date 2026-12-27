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

    expect(html).toContain('href="/week?from=bujo"');
    expect(html).toContain("<!-- compass-marketing-footer -->");
  });

  it("uses shared marketing masthead markers for the bujo path", async () => {
    const html = await Bun.file(BUJO_HTML).text();

    expect(html).toContain("<!-- compass-marketing-masthead -->");
    expect(html).toContain("<!-- compass-marketing-footer -->");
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

  // The trial pin above belongs to Compass Pro, so on its own it reads green
  // whether the page attributes that trial to Pro or to the calendar. Compass
  // Calendar is free, and this page sells syncing, so pin the free claim and
  // bar the paywalled one outright: the JSON-LD answer and the visible FAQ
  // below it both went on telling crawlers that connecting Google starts a
  // trial and then costs money.
  it("states the calendar is free rather than trial-then-paid", async () => {
    const html = await Bun.file(BUJO_HTML).text();

    expect(html).toContain(
      "Compass Calendar is free, with no card and no trial",
    );
    expect(html).not.toMatch(/Syncing starts a[^.]*trial/u);
    expect(html).not.toMatch(/needs an account, which starts/u);
  });
});
