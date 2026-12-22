import { forPageHtml } from "../../landing-static-path";
import { describe, expect, it } from "bun:test";

const route = "/guides/work-and-personal-calendars";
const origin = "https://www.compasscalendar.com";

describe("Work and personal calendars guide", () => {
  it("serves the guide with attribution and an optional trailing slash", () => {
    for (const path of [route, `${route}/?utm_source=calendar`]) {
      expect(forPageHtml(new URL(path, origin))).toBe(
        "work-and-personal-calendars.html",
      );
    }
  });

  it("links Calendar to crawlable provider instructions and to guest access", async () => {
    const calendar = await Bun.file(`${import.meta.dir}/calendar.html`).text();
    const guide = await Bun.file(
      `${import.meta.dir}/work-and-personal-calendars.html`,
    ).text();

    expect(calendar).toContain(`href="${route}"`);
    expect(guide).toContain(`rel="canonical" href="${origin}${route}"`);
    expect(guide).toContain("Google Calendar");
    expect(guide).toContain("Outlook or Microsoft 365");
    expect(guide).toContain("iCloud Calendar");
    expect(guide).toContain("app-specific password");
    expect(guide).toContain("/week?from=calendar_product");
  });

  it("teaches the account shortcuts and the reflection features", async () => {
    const guide = await Bun.file(
      `${import.meta.dir}/work-and-personal-calendars.html`,
    ).text();

    expect(guide).toContain('id="toggle"');
    expect(guide).toContain("<kbd>Shift</kbd> and a number");
    expect(guide).toContain('id="reflect"');
    expect(guide).toContain("Weekly reflection emails");
    expect(guide).toContain('href="/for/bujo"');
  });
});
