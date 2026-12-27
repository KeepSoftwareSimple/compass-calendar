import { SUPPORT_EMAIL } from "@core/constants/core.constants";
import { forPageHtml, redirectLegacyLanding } from "../../landing-static-path";
import { describe, expect, it } from "bun:test";

describe("Calendly migration guide", () => {
  const canonical = "https://www.compasscalendar.com/for/calendly-users";

  it("uses the static guide for canonical and attributed paths", () => {
    expect(forPageHtml(new URL(canonical))).toBe("for/calendly-users.html");
    expect(forPageHtml(new URL(`${canonical}/?utm_source=guide`))).toBe(
      "for/calendly-users.html",
    );
  });

  it("redirects the old address with its campaign tags", () => {
    const old = new URL(
      "https://www.compasscalendar.com/for/switch-from-calendly?utm_source=ad",
    );
    expect(forPageHtml(old)).toBeUndefined();
    const response = redirectLegacyLanding(old);
    expect(response?.status).toBe(301);
    expect(response?.headers.get("Location")).toBe(
      "/for/calendly-users?utm_source=ad",
    );
  });

  it("makes the cutover steps and import limitations visible without JavaScript", async () => {
    const guide = await Bun.file(
      `${import.meta.dir}/calendly-users.html`,
    ).text();
    expect(guide).toContain(`rel="canonical" href="${canonical}"`);
    expect(guide).toContain("Per-type schedules, date-specific hours");
    expect(guide).toContain("Existing appointments aren't copied");
    expect(guide).toContain("a 30-minute advisory session");
    expect(guide).toContain("What are you trying to decide?");
    expect(guide).toContain("private browser window");
    expect(guide).toContain("Calendly links won't redirect to Compass");
    expect(guide).toContain(
      'href="/meetings?meetingSetup=1&amp;from=calendly_switch"',
    );
    expect(guide).toContain("Import my Calendly meetings");
    expect(guide).toContain(
      "Payment prices and checkout settings aren't imported",
    );
    expect(guide).toContain("Need help switching?");
    expect(guide).toContain(`href="mailto:${SUPPORT_EMAIL}"`);
  });
});
