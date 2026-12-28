import { isBookingAttributionUrl } from "@core/booking/booking-attribution";
import {
  BOOKING_ATTRIBUTION_URL,
  billingAllowsRemovingInviteAttribution,
} from "./booking-invite-attribution";
import { describe, expect, it } from "bun:test";

describe("Meet invitation attribution", () => {
  // The event form hides Compass's own attribution link from an event's link
  // list by recognizing it. If the invite URL is ever retagged without the
  // reader following, the ad link silently returns to the event form; this
  // ties the two together so that goes red here instead.
  it("emits a link the calendar's event form recognizes as Compass's own", () => {
    expect(isBookingAttributionUrl(BOOKING_ATTRIBUTION_URL)).toBe(true);
  });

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
