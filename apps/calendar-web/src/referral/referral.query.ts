import { queryOptions, useQuery } from "@tanstack/react-query";
import { BaseApi } from "@web/api/base/base.api";
import { ReferralApi } from "@web/api/referral.api";

export const referralQueryKeys = {
  summary: ["billing", "referral"] as const,
  /** Palette copy-to-clipboard only: plain invite URL, not the summary object. */
  inviteUrl: ["billing", "referral", "invite-url"] as const,
};

export function referralSummaryQueryOptions() {
  return queryOptions({
    queryKey: referralQueryKeys.summary,
    queryFn: () => ReferralApi.getSummary(),
    staleTime: 60_000,
    retry: false,
  });
}

export function useReferralSummaryQuery(enabled: boolean) {
  return useQuery({ ...referralSummaryQueryOptions(), enabled });
}

export function referralInviteUrlQueryOptions() {
  return queryOptions({
    queryKey: referralQueryKeys.inviteUrl,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const response = await BaseApi.get<{ url: string }>(`/billing/referral`);
      const inviteUrl = response.data?.url;
      if (typeof inviteUrl !== "string" || inviteUrl.length === 0) {
        throw new Error("Referral summary missing url");
      }
      return inviteUrl;
    },
  });
}
