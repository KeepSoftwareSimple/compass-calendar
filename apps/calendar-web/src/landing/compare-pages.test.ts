import { COMPARE_PAGES, forPageHtml } from "../../landing-static-path";
import { describe, expect, it } from "bun:test";

const origin = "https://www.compasscalendar.com";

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

    it(`${pathname} is canonical, tracked and honest about prices`, async () => {
      const html = await Bun.file(`${import.meta.dir}/${file}`).text();
      expect(html).toContain(`rel="canonical" href="${origin}${pathname}"`);
      expect(html).toContain('data-landing="compare"');
      expect(html).toContain("checked December 19, 2026");
      expect(html).toContain('href="/?meetingSetup=1"');
      expect(html).toContain("<!-- compass-marketing-footer -->");
      expect(html).not.toContain("—");
    });
  }

  it("lists every comparison page in the sitemap", async () => {
    const sitemap = await Bun.file(`${import.meta.dir}/../sitemap.xml`).text();
    for (const pathname of Object.keys(COMPARE_PAGES)) {
      expect(sitemap).toContain(`<loc>${origin}${pathname}</loc>`);
    }
  });
});
