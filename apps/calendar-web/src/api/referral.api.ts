import {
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
};

export { ReferralApi };
