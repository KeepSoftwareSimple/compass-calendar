import { type ApiResponse } from "@web/api/api.types";
import { BaseApi } from "@web/api/base/base.api";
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
    const claim = spyOn(BaseApi, "post").mockResolvedValue({
      data: { claimed: false },
      status: 200,
      statusText: "OK",
      headers: {},
      config: {},
    } as ApiResponse<{ claimed: boolean }>);
    try {
      await Promise.all([claimStoredReferral(), claimStoredReferral()]);
      expect(claim).toHaveBeenCalledTimes(1);
      expect(claim).toHaveBeenCalledWith(`/billing/referral/claim`, {
        code: "ABCD2345",
      });
      expect(readStoredReferralCode()).toBeNull();
    } finally {
      claim.mockRestore();
    }
  });

  it("keeps the code when the request never reached the server", async () => {
    captureReferralFromUrl("?ref=ABCD2345");
    const claim = spyOn(BaseApi, "post").mockRejectedValue(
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
    const claim = spyOn(BaseApi, "post");
    try {
      await claimStoredReferral();
      expect(claim).not.toHaveBeenCalled();
    } finally {
      claim.mockRestore();
    }
  });
});
