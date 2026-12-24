import {
  captureAdClickProperties,
  hasAdClickParam,
} from "@web/auth/posthog/ad-click.util";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { afterEach, describe, expect, it } from "bun:test";

describe("captureAdClickProperties", () => {
  afterEach(() => {
    persistentBrowserStore.remove(STORAGE_KEYS.AD_CLICK);
  });

  it("returns nothing for a visit that didn't come from an ad", () => {
    expect(captureAdClickProperties("?utm_source=newsletter")).toEqual({});
  });

  it("keeps a Google click for later visits", () => {
    expect(captureAdClickProperties("?gclid=abc", 1_000)).toEqual({
      ad_gclid: "abc",
    });
    expect(captureAdClickProperties("", 2_000)).toEqual({ ad_gclid: "abc" });
  });

  it("formats a Meta click the way the Conversions API expects", () => {
    expect(captureAdClickProperties("?fbclid=xyz", 1_700_000_000_000)).toEqual({
      ad_fbc: "fb.1.1700000000000.xyz",
    });
  });

  it("forgets a click after 90 days", () => {
    captureAdClickProperties("?gclid=old", 0);
    expect(captureAdClickProperties("", 91 * 24 * 60 * 60 * 1000)).toEqual({});
  });
});

describe("hasAdClickParam", () => {
  it("is true only when the URL carries a click id", () => {
    expect(hasAdClickParam("?gclid=abc&utm_source=google")).toBe(true);
    expect(hasAdClickParam("?utm_source=google")).toBe(false);
    expect(hasAdClickParam("?gclid=")).toBe(false);
  });
});
