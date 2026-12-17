import { forPageHtml, redirectLegacyLanding } from "../../landing-static-path";
import { describe, expect, it } from "bun:test";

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

  it("links the homepage to the product and both CTAs to the guest calendar", async () => {
    const home = await Bun.file(`${import.meta.dir}/index.html`).text();
    const calendar = await Bun.file(`${import.meta.dir}/calendar.html`).text();

    expect(home).toContain('href="/calendar?utm_source=landing');
    expect(calendar).toContain(
      'rel="canonical" href="https://www.compasscalendar.com/calendar"',
    );
    expect(calendar.match(/href="\/week\?from=calendar_product/g)).toHaveLength(
      2,
    );
    expect(calendar).not.toContain("auth=signup");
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
