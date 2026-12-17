import { EMAIL_CONFIRMATION_REQUIRED_CODE } from "@core/types/email-lifecycle.contracts";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isApiError,
} from "@web/api/util/api.util";

const LEGACY_EMAIL_CONFIRMATION_HINT = /confirm your email|verify your email/i;

/** Matches the dedicated code and pre-deploy booking/trial messages. */
export function isEmailConfirmationRequiredError(error: unknown): boolean {
  if (!isApiError(error)) return false;
  const code = getApiErrorCode(error);
  if (code === EMAIL_CONFIRMATION_REQUIRED_CODE) return true;
  // Trial start used to refuse with no code at all, only the message.
  if (code !== undefined && code !== "BILLING_REQUIRED") return false;
  const message = getApiErrorMessage(error) ?? "";
  return LEGACY_EMAIL_CONFIRMATION_HINT.test(message);
}
