import { forPageHtml } from "../../landing-static-path";
import { MARKETING_FOOTER_GROUPS } from "./marketing/marketing-footer.copy";
import { describe, expect, it } from "bun:test";

const origin = "https://www.compasscalendar.com";
const articles = [
  ["/guides/work-and-personal-calendars", "work-and-personal-calendars.html"],
  ["/for/switch-from-calendly", "switch-from-calendly.html"],
] as const;

describe("Compass guides", () => {
  it("serves a canonical guides index discoverable from the Resources footer", async () => {
    const html = await Bun.file(`${import.meta.dir}/guides.html`).text();
    const sitemap = await Bun.file(`${import.meta.dir}/../sitemap.xml`).text();

    for (const path of ["/guides", "/guides/?utm_source=resources"]) {
      expect(forPageHtml(new URL(path, origin))).toBe("guides.html");
    }
    expect(forPageHtml(new URL("/guides/missing", origin))).toBeUndefined();
    expect(html).toContain(`rel="canonical" href="${origin}/guides"`);
    expect(sitemap).toContain(`<loc>${origin}/guides</loc>`);
    expect(
      MARKETING_FOOTER_GROUPS.find(({ title }) => title === "Resources")?.links,
    ).toContainEqual({ label: "Guides", href: "/guides" });
    for (const [route] of articles) expect(html).toContain(`href="${route}"`);
  });

  it.each(articles)(
    "keeps %s linked back to the index and its sections navigable",
    async (_path, file) => {
      const html = await Bun.file(`${import.meta.dir}/${file}`).text();
      expect(html).toContain('href="/guides"');
      expect(html).toContain('href="/start/guides.css"');
      const anchors = [...html.matchAll(/href="#([^"]+)"/g)];
      expect(anchors.length).toBeGreaterThanOrEqual(3);
      for (const [, id] of anchors) expect(html).toContain(`id="${id}"`);
    },
  );
});
