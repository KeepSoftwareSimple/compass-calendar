import { marketingLoginHref } from "@web/landing/marketing/marketing-chrome.copy";
import { describe, expect, it } from "bun:test";

describe("marketingLoginHref", () => {
  it("logs Meet visitors in to the Meet app", () => {
    expect(marketingLoginHref("meet")).toBe(
      "/meetings?auth=login&utm_source=landing&utm_campaign=meet",
    );
  });

  it("logs everyone else in to the calendar", () => {
    expect(marketingLoginHref("homepage")).toBe(
      "/week?auth=login&utm_source=landing&utm_campaign=homepage",
    );
  });
});
