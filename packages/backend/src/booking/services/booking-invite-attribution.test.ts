import { billingAllowsRemovingInviteAttribution } from "./booking-invite-attribution";
import { describe, expect, it } from "bun:test";

describe("Meet invitation attribution", () => {
  it("allows paid subscribers, including past-due grace, to remove it", () => {
    expect(
      billingAllowsRemovingInviteAttribution({ subscriptionStatus: "active" }),
    ).toBe(true);
    expect(
      billingAllowsRemovingInviteAttribution({
        subscriptionStatus: "past_due",
      }),
    ).toBe(true);
  });

  it("does not allow trial, expired or free hosts to remove it", () => {
    expect(billingAllowsRemovingInviteAttribution(undefined)).toBe(false);
    expect(
      billingAllowsRemovingInviteAttribution({
        subscriptionStatus: "trialing",
        trialEndsAt: new Date(Date.now() + 86_400_000),
      }),
    ).toBe(false);
    expect(
      billingAllowsRemovingInviteAttribution({ subscriptionStatus: "expired" }),
    ).toBe(false);
  });
});
