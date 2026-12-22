import {
  meetCheckoutRefetchInterval,
  meetCheckoutStatusDescription,
} from "@booking-web/booking/meet-checkout.util";
import { describe, expect, it } from "bun:test";

describe("meetCheckoutRefetchInterval", () => {
  const input = { startedAt: 1_000, now: 2_000, hasError: false };

  it.each(["pending", "refunding"] as const)(
    "automatically checks status while %s",
    (state) => {
      expect(meetCheckoutRefetchInterval({ ...input, state })).toBe(3500);
    },
  );

  it.each([
    "booked",
    "expired",
    "refund_failed",
    "refunded",
    undefined,
  ] as const)(
    "does not keep polling a terminal or missing status (%s)",
    (state) => {
      expect(meetCheckoutRefetchInterval({ ...input, state })).toBe(false);
    },
  );

  it("stops when the check errors or the 90-second window ends", () => {
    expect(
      meetCheckoutRefetchInterval({
        ...input,
        state: "refunding",
        hasError: true,
      }),
    ).toBe(false);
    expect(
      meetCheckoutRefetchInterval({ ...input, state: "pending", now: 91_000 }),
    ).toBe(false);
  });
});

describe("meetCheckoutStatusDescription", () => {
  const input = {
    hasToken: true,
    state: "pending" as const,
    hasError: false,
    cancelledAtStripe: false,
  };

  it("shows the unpaid-hold exit without claiming payment has happened", () => {
    expect(
      meetCheckoutStatusDescription({ ...input, cancelledAtStripe: true }),
    ).toBe(
      "You returned from checkout. Your meeting isn’t confirmed. Release the unpaid hold to choose another time, or check the status if you paid.",
    );
  });

  it("does not tell a guest to release a hold when status lookup failed", () => {
    expect(
      meetCheckoutStatusDescription({
        ...input,
        cancelledAtStripe: true,
        hasError: true,
      }),
    ).toContain("If you paid, don’t pay again.");
  });

  it("does not promise a refund until the status confirms it", () => {
    expect(
      meetCheckoutStatusDescription({ ...input, state: "refunding" }),
    ).toContain("Your payment is being refunded.");
    expect(
      meetCheckoutStatusDescription({ ...input, state: "refunded" }),
    ).toContain("Your payment was refunded.");
    expect(
      meetCheckoutStatusDescription({ ...input, state: "refund_failed" }),
    ).toContain("the refund needs review");
  });
});
