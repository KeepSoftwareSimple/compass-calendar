import {
  EMAIL_SIGNUP_HONEYPOT_FIELD_ID,
  EMAIL_SIGNUP_MIN_FORM_MS,
  EMAIL_SIGNUP_STARTED_AT_FIELD_ID,
} from "@core/auth/email-signup-abuse.constants";
import { Logger } from "@core/logger/winston.logger";
import { type AuthFormField } from "@backend/common/middleware/supertokens.middleware.types";
import { getFormFieldValue } from "@backend/common/middleware/supertokens.middleware.util";

const logger = Logger("app:auth.signup-abuse");

export type EmailSignupAbuseReason = "honeypot" | "too_fast";

const SIGNUP_REJECT_MESSAGE =
  "Something went wrong. Please try again in a moment.";

export function emailSignupAbuseRejectMessage(): string {
  return SIGNUP_REJECT_MESSAGE;
}

/** Returns a rejection reason when the signup looks automated. */
export function assessEmailSignupAbuse(
  formFields: AuthFormField[] | undefined,
  nowMs = Date.now(),
): EmailSignupAbuseReason | null {
  const fields = formFields ?? [];
  const honeypot = getFormFieldValue(fields, EMAIL_SIGNUP_HONEYPOT_FIELD_ID);
  if (honeypot?.trim()) {
    return "honeypot";
  }

  const startedRaw = getFormFieldValue(
    fields,
    EMAIL_SIGNUP_STARTED_AT_FIELD_ID,
  );
  const startedMs = startedRaw ? Number(startedRaw) : Number.NaN;
  if (
    !Number.isFinite(startedMs) ||
    nowMs - startedMs < EMAIL_SIGNUP_MIN_FORM_MS
  ) {
    return "too_fast";
  }

  return null;
}

export function logEmailSignupAbuse(reason: EmailSignupAbuseReason): void {
  logger.info("Email signup rejected", { reason });
}
