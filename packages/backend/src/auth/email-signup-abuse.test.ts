import {
  EMAIL_SIGNUP_HONEYPOT_FIELD_ID,
  EMAIL_SIGNUP_MIN_FORM_MS,
  EMAIL_SIGNUP_STARTED_AT_FIELD_ID,
} from "@core/auth/email-signup-abuse.constants";
import { assessEmailSignupAbuse } from "@backend/auth/email-signup-abuse";
import { describe, expect, it } from "bun:test";

const fields = (
  extras: Array<{ id: string; value: string }> = [],
): Array<{ id: string; value: string }> => [
  { id: "email", value: "person@example.com" },
  { id: "password", value: "ValidPassword1!" },
  { id: "name", value: "Person" },
  ...extras,
];

describe("assessEmailSignupAbuse", () => {
  const now = 1_700_000_000_000;

  it("accepts a signup with an empty honeypot and enough fill time", () => {
    expect(
      assessEmailSignupAbuse(
        fields([
          { id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "" },
          {
            id: EMAIL_SIGNUP_STARTED_AT_FIELD_ID,
            value: String(now - EMAIL_SIGNUP_MIN_FORM_MS),
          },
        ]),
        now,
      ),
    ).toBeNull();
  });

  it("rejects when the honeypot field is filled", () => {
    expect(
      assessEmailSignupAbuse(
        fields([
          { id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "bot@spam.com" },
          {
            id: EMAIL_SIGNUP_STARTED_AT_FIELD_ID,
            value: String(now - EMAIL_SIGNUP_MIN_FORM_MS),
          },
        ]),
        now,
      ),
    ).toBe("honeypot");
  });

  it("rejects when the form was submitted too quickly", () => {
    expect(
      assessEmailSignupAbuse(
        fields([
          { id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "" },
          {
            id: EMAIL_SIGNUP_STARTED_AT_FIELD_ID,
            value: String(now - 100),
          },
        ]),
        now,
      ),
    ).toBe("too_fast");
  });

  it("rejects when the started-at field is missing", () => {
    expect(
      assessEmailSignupAbuse(
        fields([{ id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "" }]),
        now,
      ),
    ).toBe("too_fast");
  });
});
