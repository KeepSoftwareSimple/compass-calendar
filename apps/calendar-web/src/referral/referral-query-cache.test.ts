import "@web/__tests__/web.test.init";
import { QueryClient } from "@tanstack/react-query";
import { type ReferralSummaryResponse } from "@core/types/referral.types";
import { type ApiResponse } from "@web/api/api.types";
import { BaseApi } from "@web/api/base/base.api";
import { ReferralApi } from "@web/api/referral.api";
import {
  referralInviteUrlQueryOptions,
  referralQueryKeys,
  referralSummaryQueryOptions,
} from "@web/referral/referral.query";
import { describe, expect, it, spyOn } from "bun:test";

const referralSummary = (): ReferralSummaryResponse => ({
  code: "ABCD2345",
  url: "https://www.compasscalendar.com/?ref=ABCD2345",
  signedUp: 1,
  rewarded: 0,
  credit: { amount: 799, currency: "usd" },
  referredDiscountPending: false,
});

describe("referral query cache keys", () => {
  it("serves a string URL to the palette after billing summary was cached", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(referralQueryKeys.summary, referralSummary());
    const get = spyOn(BaseApi, "get").mockResolvedValue({
      data: { url: "https://www.compasscalendar.com/?ref=PALETTE" },
      status: 200,
      statusText: "OK",
      headers: {},
      config: {},
    } as ApiResponse<{ url: string }>);
    try {
      const inviteUrl = await queryClient.fetchQuery(
        referralInviteUrlQueryOptions(),
      );

      expect(typeof inviteUrl).toBe("string");
      expect(inviteUrl).toBe("https://www.compasscalendar.com/?ref=PALETTE");
      expect(get).toHaveBeenCalledTimes(1);
    } finally {
      get.mockRestore();
    }
  });

  it("serves summary to billing after palette invite URL was cached", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(
      referralQueryKeys.inviteUrl,
      "https://www.compasscalendar.com/?ref=ONLYURL",
    );
    const getSummary = spyOn(ReferralApi, "getSummary").mockResolvedValue(
      referralSummary(),
    );
    try {
      const summary = await queryClient.fetchQuery(
        referralSummaryQueryOptions(),
      );

      expect(summary.credit).toEqual({ amount: 799, currency: "usd" });
      expect(getSummary).toHaveBeenCalledTimes(1);
    } finally {
      getSummary.mockRestore();
    }
  });
});
