import { queryOptions, useQuery } from "@tanstack/react-query";
import { ReferralApi } from "@web/api/referral.api";

export const referralQueryKeys = {
  summary: ["billing", "referral"] as const,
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
