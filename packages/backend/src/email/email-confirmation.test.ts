import { renderEmailConfirmation } from "@backend/email/email-confirmation";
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
