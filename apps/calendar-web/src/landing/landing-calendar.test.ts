import {
  BILLING_PLAN,
  type BillingDisplayPrice,
} from "@core/constants/billing.constants";
import { formatBillingMoney } from "@web/billing/billing-display";
import { forPageHtml, redirectLegacyLanding } from "../../landing-static-path";
import { describe, expect, it } from "bun:test";

/**
 * `/calendar` is static HTML, copied into the build verbatim, so it cannot
 * import `BILLING_PLAN` the way Meet landing and AuthModal do. These
 * assertions are the seam: they read the monthly price, interval, and trial
 * length back out of the copy. The annual "$79.99" line is not pinned: that
 * yearly figure has no owner in `BILLING_PLAN`.
 */
const INTERVAL_SHORT: Record<BillingDisplayPrice["interval"], string> = {
  day: "day",
  week: "wk",
  month: "mo",
  year: "yr",
};

function displayPrice(): string {
  return formatBillingMoney(
    BILLING_PLAN.DISPLAY_PRICE.amount,
    BILLING_PLAN.DISPLAY_PRICE.currency,
  );
}

describe("Compass Calendar product landing", () => {
  it("serves the marketing page with or without attribution and trailing slash", () => {
    for (const path of ["/calendar", "/calendar/?utm_source=landing"]) {
      expect(
        forPageHtml(new URL(path, "https://www.compasscalendar.com")),
      ).toBe("calendar.html");
    }
    expect(
      forPageHtml(new URL("https://www.compasscalendar.com/week")),
    ).toBeUndefined();
  });

  it("links the homepage to the product, both CTAs to the guest calendar, and offers the trial", async () => {
    const home = await Bun.file(`${import.meta.dir}/index.html`).text();
    const calendar = await Bun.file(`${import.meta.dir}/calendar.html`).text();

    expect(home).toContain('href="/calendar?from=homepage"');
    expect(calendar).toContain(
      'rel="canonical" href="https://www.compasscalendar.com/calendar"',
    );
    expect(calendar.match(/href="\/week\?from=calendar_product/g)).toHaveLength(
      2,
    );
    // Guest mode stays the main button; the trial is the second way in.
    expect(
      calendar.match(/href="\/\?auth=signup&amp;from=calendar_product"/g),
    ).toHaveLength(2);
  });

  it("distinguishes the website from the calendar app without an app-wide free price", async () => {
    const home = await Bun.file(`${import.meta.dir}/index.html`).text();
    const calendar = await Bun.file(`${import.meta.dir}/calendar.html`).text();
    const appShell = await Bun.file(`${import.meta.dir}/../index.html`).text();
    const readJsonLd = (html: string) =>
      JSON.parse(
        html.match(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
        )?.[1] ?? "null",
      );
    const website = readJsonLd(home);
    const app = readJsonLd(calendar);
    expect(website["@graph"][0]).toMatchObject({
      "@type": "WebSite",
      url: "https://www.compasscalendar.com/",
    });
    expect(app).toMatchObject({
      "@type": "WebApplication",
      name: "Compass Calendar",
      url: "https://www.compasscalendar.com/calendar",
    });
    expect(app.offers).toBeUndefined();
    expect(appShell).not.toContain('type="application/ld+json"');
    expect(calendar).toContain("Connect Google Calendar, Outlook, or iCloud");
    expect(calendar).toContain(
      'property="og:url" content="https://www.compasscalendar.com/calendar"',
    );
  });

  it("uses distinct, correctly sized share previews for the suite and each product", async () => {
    const home = await Bun.file(`${import.meta.dir}/index.html`).text();
    const calendar = await Bun.file(`${import.meta.dir}/calendar.html`).text();
    expect(home).toContain(
      'property="og:image" content="https://www.compasscalendar.com/start/homepage-preview.png"',
    );
    expect(calendar).toContain(
      'property="og:image" content="https://www.compasscalendar.com/start/calendar-preview.png"',
    );
    const images = await Promise.all(
      [
        "homepage-preview.png",
        "calendar-preview.png",
        "meetings-preview.png",
      ].map(async (file) =>
        Bun.file(`${import.meta.dir}/${file}`).arrayBuffer(),
      ),
    );
    for (const image of images) {
      const view = new DataView(image);
      expect(view.getUint32(0)).toBe(0x89504e47); // PNG signature
      expect(view.getUint32(16)).toBe(1200);
      expect(view.getUint32(20)).toBe(630);
    }
    expect(new Set(images.map((image) => Bun.hash(image))).size).toBe(3);
  });

  it("quotes the monthly price and trial from the billing plan", async () => {
    const html = await Bun.file(`${import.meta.dir}/calendar.html`).text();
    const quoted = `${displayPrice()}/${INTERVAL_SHORT[BILLING_PLAN.DISPLAY_PRICE.interval]}`;

    expect(html).toContain(quoted);
    expect(html).toContain(`${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day`);
  });
});

describe("retired products page", () => {
  it("sends /products to the plan on the homepage", () => {
    for (const path of ["/products", "/products/"]) {
      const url = new URL(path, "https://www.compasscalendar.com");
      expect(forPageHtml(url)).toBeUndefined();
      const response = redirectLegacyLanding(url);
      expect(response?.status).toBe(301);
      expect(response?.headers.get("Location")).toBe("/#plan");
    }
  });
});
