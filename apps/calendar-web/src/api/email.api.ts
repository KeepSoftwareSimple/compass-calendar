import {
  type EmailConfirmationResendResponse,
  EmailConfirmationResendResponseSchema,
} from "@core/types/email-lifecycle.contracts";
import { BaseApi } from "@web/api/base/base.api";

export const EmailApi = {
  async resendConfirmation(): Promise<EmailConfirmationResendResponse> {
    const response = await BaseApi.post<unknown>(
      `/email/confirmation/resend`,
      {},
    );
    return EmailConfirmationResendResponseSchema.parse(response.data);
  },
};
