import { resolveLandingCrtCss } from "@web/landing/resolve-landing-crt-css";
import { describe, expect, it } from "bun:test";

const LANDING_DIR = `${import.meta.dir}`;

describe("landing crt.css bundle", () => {
  it("inlines marketing chrome", async () => {
    const css = await resolveLandingCrtCss(LANDING_DIR);

    expect(css).not.toContain('@import "./marketing/marketing-chrome.css"');
    expect(css).toContain(".site-footer");
  });
});
