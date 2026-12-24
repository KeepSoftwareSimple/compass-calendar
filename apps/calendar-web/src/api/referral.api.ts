import {
  type ReferralClaimResponse,
  ReferralClaimResponseSchema,
  type ReferralSummaryResponse,
  ReferralSummaryResponseSchema,
} from "@core/types/referral.types";
import { BaseApi } from "@web/api/base/base.api";

const ReferralApi = {
  async getSummary(): Promise<ReferralSummaryResponse> {
    const response =
      await BaseApi.get<ReferralSummaryResponse>(`/billing/referral`);
    return ReferralSummaryResponseSchema.parse(response.data);
  },

  async claim(code: string): Promise<ReferralClaimResponse> {
    const response = await BaseApi.post<ReferralClaimResponse>(
      `/billing/referral/claim`,
      { code },
    );
    return ReferralClaimResponseSchema.parse(response.data);
  },
};

export { ReferralApi };
