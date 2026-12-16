import {
  ownsEmail,
  renderEmailConfirmation,
  verifiedSignupCountFilter,
} from "@backend/email/email-confirmation";
import { describe, expect, it } from "bun:test";

describe("ownsEmail", () => {
  it("is false for a password signup that hasn't confirmed", () => {
    expect(ownsEmail({})).toBe(false);
  });

  it("is true once the address is confirmed", () => {
    expect(ownsEmail({ emailConfirmedAt: new Date() })).toBe(true);
  });

  it("is true for a provider login", () => {
    expect(ownsEmail({ google: { googleId: "g-1", picture: "" } })).toBe(true);
    expect(
      ownsEmail({
        identities: [
          {
            provider: "microsoft",
            subjectId: "m-1",
            email: "person@example.com",
            linkedAt: new Date(),
          },
        ],
      }),
    ).toBe(true);
    expect(
      ownsEmail({
        identities: [
          {
            provider: "apple",
            subjectId: "a-1",
            email: "person@icloud.com",
            linkedAt: new Date(),
          },
        ],
      }),
    ).toBe(true);
  });
});

describe("verifiedSignupCountFilter", () => {
  it("counts confirmed password signups and OAuth identities", () => {
    expect(verifiedSignupCountFilter()).toEqual({
      $or: [
        { emailConfirmedAt: { $exists: true } },
        { "google.googleId": { $exists: true } },
        { "identities.0": { $exists: true } },
      ],
    });
  });
});

describe("renderEmailConfirmation", () => {
  it("links to the confirm page", () => {
    const email = renderEmailConfirmation(
      "https://api.example.com/api/email/confirm?token=abc",
      "Sam",
    );
    expect(email.subject).toBe("Confirm your email for Compass Calendar");
    expect(email.html).toContain(
      "https://api.example.com/api/email/confirm?token=abc",
    );
    expect(email.text).toContain("Confirm your email");
  });
});
