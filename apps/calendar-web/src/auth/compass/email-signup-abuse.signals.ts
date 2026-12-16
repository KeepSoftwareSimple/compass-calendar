import {
  EMAIL_SIGNUP_HONEYPOT_FIELD_ID,
  EMAIL_SIGNUP_STARTED_AT_FIELD_ID,
} from "@core/auth/email-signup-abuse.constants";

export interface EmailSignupClientSignals {
  honeypot: string;
  startedAtMs: number;
}

export function emailSignupAbuseFormFields(
  signals: EmailSignupClientSignals,
): Array<{ id: string; value: string }> {
  return [
    { id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: signals.honeypot },
    {
      id: EMAIL_SIGNUP_STARTED_AT_FIELD_ID,
      value: String(signals.startedAtMs),
    },
  ];
}
