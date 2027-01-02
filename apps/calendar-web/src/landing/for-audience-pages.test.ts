import { BILLING_PLAN } from "@core/constants/billing.constants";
import { SUPPORT_EMAIL } from "@core/constants/core.constants";
import { formatBillingMoney } from "@web/billing/billing-display";
import { FOR_GUIDE_PAGES, forPageHtml } from "../../landing-static-path";
import { describe, expect, it } from "bun:test";

const origin = "https://www.compasscalendar.com";
const newPages = Object.entries(FOR_GUIDE_PAGES).filter(
  ([pathname]) => pathname !== "/for/calendly-users",
);

async function source(file: string): Promise<string> {
  return Bun.file(`${import.meta.dir}/${file.replace("for/", "")}`).text();
}

describe("audience pages under /for", () => {
  it.each(newPages)(
    "serves %s with and without ad parameters",
    (pathname, file) => {
      expect(forPageHtml(new URL(pathname, origin))).toBe(file);
      expect(
        forPageHtml(new URL(`${pathname}/?utm_source=google`, origin)),
      ).toBe(file);
    },
  );

  it.each(newPages)(
    "%s is canonical, listed, and sends visitors to set up a free link",
    async (pathname, file) => {
      const html = await source(file);
      const forIndex = await source("for.html");
      const sitemap = await Bun.file(
        `${import.meta.dir}/../sitemap.xml`,
      ).text();

      expect(html).toContain(`rel="canonical" href="${origin}${pathname}"`);
      const setupHref =
        pathname === "/for/consultants"
          ? "/meetings?meetingSetup=1&amp;from=consultants_paid_setup"
          : "/meetings?meetingSetup=1";
      expect(html).toContain(`data-guide-campaign href="${setupHref}"`);
      expect(html).toContain("<!-- compass-marketing-footer -->");
      if (pathname === "/for/consultants") {
        // Preserve Tyler's verbatim, signed founder note; enforce the style
        // rule everywhere else, including other text on this page.
        const founderLine =
          "There’s one flat price—I don’t take a cut of your sessions—and it skips the bloat you were forced to pay for but never use.";
        expect(html).toContain(founderLine);
        expect(html.replace(founderLine, "")).not.toContain("—");
      } else {
        expect(html).not.toContain("—");
      }
      expect(forIndex).toContain(`href="${pathname}"`);
      expect(sitemap).toContain(`<loc>${origin}${pathname}</loc>`);
    },
  );

  it.each(Object.entries(FOR_GUIDE_PAGES))(
    "%s explains the last-minute reminder exception",
    async (_pathname, file) => {
      const html = await source(file);
      expect(html).toMatch(/less than an hour (ahead|away)/);
      expect(html).not.toContain("before every meeting");
    },
  );

  it("quotes the monthly price from the billing plan where it names one", async () => {
    const price = formatBillingMoney(
      BILLING_PLAN.DISPLAY_PRICE.amount,
      BILLING_PLAN.DISPLAY_PRICE.currency,
    );
    for (const [, file] of newPages) {
      const html = await source(file);
      const named = html.match(/\$\d+(\.\d+)? a month/g) ?? [];
      for (const quote of named) expect(quote).toBe(`${price} a month`);
      // #5824's consultant meta tags say "$7.99/month", which the "a month"
      // pattern does not see. Changing DISPLAY_PRICE would leave search and
      // Open Graph on the old number after the body quotes were updated.
      const slashed = html.match(/\$\d+(?:\.\d+)?\/(?:month|mo)\b/g) ?? [];
      for (const quote of slashed) {
        expect(quote).toBe(
          quote.endsWith("/month")
            ? `${price}/${BILLING_PLAN.DISPLAY_PRICE.interval}`
            : `${price}/mo`,
        );
      }
    }
  });

  it.each(Object.entries(FOR_GUIDE_PAGES))(
    "%s mails SUPPORT_EMAIL when it offers a mailto",
    async (_pathname, file) => {
      const html = await source(file);
      const mailtos = html.match(/href="mailto:[^"]+"/g) ?? [];
      for (const href of mailtos) {
        expect(href).toBe(`href="mailto:${SUPPORT_EMAIL}"`);
      }
    },
  );
});
