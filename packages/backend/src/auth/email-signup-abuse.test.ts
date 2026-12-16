import {
  EMAIL_SIGNUP_FILL_MS_FIELD_ID,
  EMAIL_SIGNUP_HONEYPOT_FIELD_ID,
  EMAIL_SIGNUP_MIN_FORM_MS,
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
  it("accepts a signup with an empty honeypot and enough client fill time", () => {
    expect(
      assessEmailSignupAbuse(
        fields([
          { id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "" },
          {
            id: EMAIL_SIGNUP_FILL_MS_FIELD_ID,
            value: String(EMAIL_SIGNUP_MIN_FORM_MS),
          },
        ]),
      ),
    ).toBeNull();
  });

  it("does not compare fill time to server clock", () => {
    expect(
      assessEmailSignupAbuse(
        fields([
          { id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "" },
          {
            id: EMAIL_SIGNUP_FILL_MS_FIELD_ID,
            value: String(EMAIL_SIGNUP_MIN_FORM_MS + 60_000),
          },
        ]),
      ),
    ).toBeNull();
  });

  it("rejects when the honeypot field is filled", () => {
    expect(
      assessEmailSignupAbuse(
        fields([
          { id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "bot@spam.com" },
          {
            id: EMAIL_SIGNUP_FILL_MS_FIELD_ID,
            value: String(EMAIL_SIGNUP_MIN_FORM_MS),
          },
        ]),
      ),
    ).toBe("honeypot");
  });

  it("rejects when the form was submitted too quickly", () => {
    expect(
      assessEmailSignupAbuse(
        fields([
          { id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "" },
          {
            id: EMAIL_SIGNUP_FILL_MS_FIELD_ID,
            value: "100",
          },
        ]),
      ),
    ).toBe("too_fast");
  });

  it("rejects when the fill-ms field is missing", () => {
    expect(
      assessEmailSignupAbuse(
        fields([{ id: EMAIL_SIGNUP_HONEYPOT_FIELD_ID, value: "" }]),
      ),
    ).toBe("too_fast");
  });
});
