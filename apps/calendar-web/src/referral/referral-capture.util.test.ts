import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { formatReferralStats } from "@web/referral/referral.copy";
import {
  captureReferralFromUrl,
  clearStoredReferralCode,
  readStoredReferralCode,
} from "@web/referral/referral-capture.util";
import { afterEach, describe, expect, it } from "bun:test";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("referral capture", () => {
  afterEach(() => persistentBrowserStore.remove(STORAGE_KEYS.REFERRAL));

  it("remembers a code from a link, in upper case", () => {
    expect(captureReferralFromUrl("?ref=abcd2345&utm_source=x", 1_000)).toEqual(
      { code: "ABCD2345", fromLink: true },
    );
    expect(captureReferralFromUrl("", 2_000)).toEqual({
      code: "ABCD2345",
      fromLink: false,
    });
  });

  it("ignores malformed codes and forgets old ones", () => {
    expect(captureReferralFromUrl("?ref=<script>")).toBeNull();
    captureReferralFromUrl("?ref=ABCD2345", 0);
    expect(readStoredReferralCode(59 * DAY_MS)).toBe("ABCD2345");
    expect(readStoredReferralCode(61 * DAY_MS)).toBeNull();
    clearStoredReferralCode();
    expect(readStoredReferralCode(0)).toBeNull();
  });

  it("summarizes friends who joined and months earned", () => {
    expect(formatReferralStats(0, 0)).toBeNull();
    expect(formatReferralStats(1, 0)).toBe("1 friend joined");
    expect(formatReferralStats(3, 2)).toBe(
      "3 friends joined, 2 free months earned",
    );
  });
});
