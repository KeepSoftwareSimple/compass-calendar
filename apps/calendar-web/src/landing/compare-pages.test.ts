import { BILLING_PLAN } from "@core/constants/billing.constants";
import { formatBillingMoney } from "@web/billing/billing-display";
import { COMPARE_PAGES, forPageHtml } from "../../landing-static-path";
import { describe, expect, it } from "bun:test";

const origin = "https://www.compasscalendar.com";

/**
 * Comparison pages are static HTML, copied into the build verbatim, so they
 * cannot import `BILLING_PLAN` the way Meet landing does. These assertions
 * are the seam: they read the monthly price, interval, and trial length back
 * out of the copy. The annual "$79.99" line is not pinned: that yearly
 * figure has no owner in `BILLING_PLAN`.
 */

function displayPrice(): string {
  return formatBillingMoney(
    BILLING_PLAN.DISPLAY_PRICE.amount,
    BILLING_PLAN.DISPLAY_PRICE.currency,
  );
}

describe("comparison pages", () => {
  for (const [pathname, file] of Object.entries(COMPARE_PAGES)) {
    it(`serves ${pathname} with and without ad parameters`, () => {
      expect(forPageHtml(new URL(pathname, origin))).toBe(file);
      expect(
        forPageHtml(
          new URL(`${pathname}/?utm_source=google&gclid=abc`, origin),
        ),
      ).toBe(file);
    });

    it(`${pathname} is canonical, tracked, and dated`, async () => {
      const html = await Bun.file(`${import.meta.dir}/${file}`).text();
      expect(html).toContain(`rel="canonical" href="${origin}${pathname}"`);
      expect(html).toContain('data-landing="compare"');
      expect(html).toContain(
        'property="og:image" content="https://www.compasscalendar.com/start/meetings-preview.png"',
      );
      expect(html).toContain("checked December 19, 2026");
      expect(html).toContain('href="/meetings?meetingSetup=1"');
      expect(html).toContain("<!-- compass-marketing-footer -->");
      expect(html).not.toContain("—");
    });

    it(`${pathname} quotes the monthly price and trial from the billing plan`, async () => {
      const html = await Bun.file(`${import.meta.dir}/${file}`).text();

      expect(html).toContain(
        `${displayPrice()} a ${BILLING_PLAN.DISPLAY_PRICE.interval}`,
      );
      expect(html).toContain(`${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day`);
    });
  }

  it("compares paid booking on the two paid plans", async () => {
    const html = await Bun.file(
      `${import.meta.dir}/calendly-alternative.html`,
    ).text();
    expect(html).toContain("Payment before booking");
    expect(html).toContain("Compass Pro: USD card payments via Stripe");
    expect(html).toContain("no Compass transaction fee");
    expect(html).toContain("Stripe processing fees apply");
    expect(html).toContain("Standard: Stripe or PayPal");
  });

  it("lists every comparison page in the sitemap", async () => {
    const sitemap = await Bun.file(`${import.meta.dir}/../sitemap.xml`).text();
    for (const pathname of Object.keys(COMPARE_PAGES)) {
      expect(sitemap).toContain(`<loc>${origin}${pathname}</loc>`);
    }
  });
});
