import {
  billingConfirmationContent,
  billingConfirmationFor,
  meetPaymentTrialEndingContent,
} from "@backend/email/billing-confirmation";
import { describe, expect, it } from "bun:test";

describe("billing confirmation email", () => {
  it("fires only on a real subscribe or cancel transition", () => {
    const paying = { status: "trialing", cancelAtPeriodEnd: false };
    const canceling = { status: "active", cancelAtPeriodEnd: true };
    expect(
      billingConfirmationFor(
        { subscriptionStatus: "awaiting_checkout" },
        paying,
      ),
    ).toBe("subscribed");
    expect(
      billingConfirmationFor({ subscriptionStatus: "canceled" }, paying),
    ).toBe("subscribed");
    expect(
      billingConfirmationFor(
        { subscriptionStatus: "trialing" },
        {
          status: "active",
          cancelAtPeriodEnd: false,
        },
      ),
    ).toBeNull();
    expect(
      billingConfirmationFor(
        { subscriptionStatus: "active", cancelAtPeriodEnd: false },
        canceling,
      ),
    ).toBe("canceled");
    expect(
      billingConfirmationFor(
        { subscriptionStatus: "active", cancelAtPeriodEnd: true },
        canceling,
      ),
    ).toBeNull();
  });

  it("tells the user what happens next and asks for feedback", () => {
    const subscribed = billingConfirmationContent("subscribed", {
      subscriptionStatus: "trialing",
      trialEndsAt: new Date("2026-12-12T00:00:00Z"),
    });
    expect(subscribed.paragraphs.join(" ")).toContain(
      "until December 12, 2026",
    );
    expect(subscribed.paragraphs.join(" ")).toContain(
      "your invite link is in Settings > Billing",
    );

    const canceled = billingConfirmationContent("canceled", {
      subscriptionStatus: "active",
      cancelAtPeriodEnd: true,
      currentPeriodEnd: new Date("2027-01-05T00:00:00Z"),
    });
    const body = canceled.paragraphs.join(" ");
    expect(canceled.subject).toBe("Your Compass subscription won't renew");
    expect(body).toContain("access until January 5, 2027");
    expect(body).toContain("what made you decide to cancel?");
    expect(body).not.toContain("Just reply to this email");
    expect(body).not.toContain("—");
  });

  it("confirms a canceled trial will end before the first charge", () => {
    const canceled = billingConfirmationContent("canceled", {
      subscriptionStatus: "trialing",
      cancelAtPeriodEnd: true,
      trialEndsAt: new Date("2026-12-12T00:00:00Z"),
      currentPeriodEnd: new Date("2027-01-05T00:00:00Z"),
    });
    const body = canceled.paragraphs.join(" ");
    expect(canceled.subject).toBe("Your Compass trial won't renew");
    expect(body).toContain("access until December 12, 2026");
    expect(body).toContain("You won't be charged when your trial ends.");
    expect(body).toContain("what made you decide to cancel?");
    expect(body).not.toContain("I read every reply");
  });
});

it("reminds a paid-booking trial host without suggesting an automatic charge or cancellation", () => {
  const copy = meetPaymentTrialEndingContent(new Date("2027-01-25T13:00:00Z"));
  expect(copy.paragraphs.join(" ")).toContain("January 25, 2027");
  expect(copy.paragraphs.join(" ")).toContain("won't be charged automatically");
  expect(copy.paragraphs.join(" ")).toContain(
    "existing bookings and payments are unchanged",
  );
});
