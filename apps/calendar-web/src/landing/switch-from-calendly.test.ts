import { forPageHtml } from "../../landing-static-path";
import { describe, expect, it } from "bun:test";

describe("Calendly migration guide", () => {
  const canonical = "https://www.compasscalendar.com/for/switch-from-calendly";

  it("uses the static guide for canonical and attributed paths", () => {
    expect(forPageHtml(new URL(canonical))).toBe(
      "for/switch-from-calendly.html",
    );
    expect(forPageHtml(new URL(`${canonical}/?utm_source=guide`))).toBe(
      "for/switch-from-calendly.html",
    );
  });

  it("makes the cutover steps and import limitations visible without JavaScript", async () => {
    const guide = await Bun.file(
      `${import.meta.dir}/switch-from-calendly.html`,
    ).text();
    expect(guide).toContain(`rel="canonical" href="${canonical}"`);
    expect(guide).toContain("Per-type schedules, date-specific hours");
    expect(guide).toContain("Existing appointments aren't copied");
    expect(guide).toContain("private browser window");
    expect(guide).toContain("Calendly links won't redirect to Compass");
    expect(guide).toContain(
      'href="/meetings?meetingSetup=1&amp;utm_source=calendly_switch_guide"',
    );
  });
});
