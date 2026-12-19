import { mockEnv } from "@backend/__tests__/helpers/mock.setup";
import {
  emailConfirmationDeliveryAllowed,
  renderEmailConfirmation,
} from "@backend/email/email-confirmation";
import { describe, expect, it } from "bun:test";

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

describe("emailConfirmationDeliveryAllowed", () => {
  it("never sends a confirmation to a probe or Resend test inbox", () => {
    using _env = mockEnv({ EMAIL_PROVIDER: "resend", EMAIL_ALLOWLIST: [] });

    expect(
      emailConfirmationDeliveryAllowed("probe.1@compasscaltest.invalid"),
    ).toBe(false);
    expect(emailConfirmationDeliveryAllowed("bounced@resend.dev")).toBe(false);
    expect(emailConfirmationDeliveryAllowed("person@gmail.com")).toBe(true);
  });

  it("leaves the log provider alone so local runs still render", () => {
    using _env = mockEnv({ EMAIL_PROVIDER: "log", EMAIL_ALLOWLIST: [] });

    expect(emailConfirmationDeliveryAllowed("guest@example.com")).toBe(true);
  });
});
