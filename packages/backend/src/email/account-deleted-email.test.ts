import { renderAccountDeletedEmail } from "@backend/email/account-deleted-email";
import { describe, expect, it } from "bun:test";

describe("renderAccountDeletedEmail", () => {
  it("confirms the deletion, the canceled billing, and the untouched calendars", () => {
    const { subject, text } = renderAccountDeletedEmail("Ada");

    expect(subject).toBe("Your Compass account is deleted");
    expect(text).toContain("Hey Ada,");
    expect(text).toContain("Your Compass account and its data are deleted.");
    expect(text).toContain("Any trial or subscription is canceled.");
    expect(text).toContain("Your connected calendars weren't changed.");
  });
});
