import { ReferralApi } from "@web/api/referral.api";
import { claimStoredReferral } from "@web/referral/claim-stored-referral";
import {
  captureReferralFromUrl,
  clearStoredReferralCode,
  readStoredReferralCode,
} from "@web/referral/referral-capture.util";
import { afterEach, describe, expect, it, spyOn } from "bun:test";

describe("claimStoredReferral", () => {
  afterEach(clearStoredReferralCode);

  it("sends the stored code once and forgets it after the server answers", async () => {
    captureReferralFromUrl("?ref=ABCD2345");
    const claim = spyOn(ReferralApi, "claim").mockResolvedValue({
      claimed: false,
    });
    try {
      await Promise.all([claimStoredReferral(), claimStoredReferral()]);
      expect(claim).toHaveBeenCalledTimes(1);
      expect(claim).toHaveBeenCalledWith("ABCD2345");
      expect(readStoredReferralCode()).toBeNull();
    } finally {
      claim.mockRestore();
    }
  });

  it("keeps the code when the request never reached the server", async () => {
    captureReferralFromUrl("?ref=ABCD2345");
    const claim = spyOn(ReferralApi, "claim").mockRejectedValue(
      new TypeError("Failed to fetch"),
    );
    try {
      await claimStoredReferral();
      expect(readStoredReferralCode()).toBe("ABCD2345");
    } finally {
      claim.mockRestore();
    }
  });

  it("does nothing without a stored code", async () => {
    const claim = spyOn(ReferralApi, "claim");
    try {
      await claimStoredReferral();
      expect(claim).not.toHaveBeenCalled();
    } finally {
      claim.mockRestore();
    }
  });
});
