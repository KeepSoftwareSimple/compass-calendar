import { resolveLandingCrtCss } from "@web/landing/resolve-landing-crt-css";
import { describe, expect, it } from "bun:test";

const LANDING_DIR = `${import.meta.dir}`;

describe("landing crt.css bundle", () => {
  it("inlines marketing chrome and hides mobile-home on desktop", async () => {
    const css = await resolveLandingCrtCss(LANDING_DIR);

    expect(css).not.toContain('@import "./marketing/marketing-chrome.css"');
    expect(css).toContain(".mobile-home");
    expect(css).toMatch(/\.mobile-home\s*\{[^}]*display:\s*none/);
  });
});
