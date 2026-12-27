import { BILLING_PLAN } from "@core/constants/billing.constants";
import { CONFIG } from "@backend/common/constants/config.constants";
import { WELCOME_SEQUENCE_CONTENT } from "@backend/email/welcome-sequence.content";
import { describe, expect, it } from "bun:test";

/**
 * The card-less trial-ending email can import `BILLING_PLAN` the way Meet
 * landing does. These assertions are the seam: they read the monthly price
 * and interval back out of the copy. The annual "$79.99" line is not pinned:
 * that yearly figure has no owner in `BILLING_PLAN`.
 */
function displayPrice(): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: BILLING_PLAN.DISPLAY_PRICE.currency.toUpperCase(),
  }).format(BILLING_PLAN.DISPLAY_PRICE.amount / 100);
}

const appUrl = CONFIG.FRONTEND_URL.replace(/\/$/, "");

// Settings is a modal in calendar-web, not a route, so every CTA must use a
// URL the app actually handles: the root or `?settings=<page>`. A `/settings/...` path renders the 404 view.
describe("welcome sequence content links", () => {
  it("sends every tip email to the app root", () => {
    for (const key of [
      "cmd-k",
      "shortcut-list",
      "jump-around",
      "adjusting-times",
      "roundup",
    ] as const) {
      expect(WELCOME_SEQUENCE_CONTENT[key].cta.href).toBe(appUrl);
    }
  });

  it("numbers the six onboarding emails and introduces review controls in the final email", () => {
    const keys = [
      "cmd-k",
      "shortcut-list",
      "jump-around",
      "adjusting-times",
      "roundup",
      "weekly-review",
    ] as const;
    keys.forEach((key, index) =>
      expect(WELCOME_SEQUENCE_CONTENT[key].subject).toContain(`(${index}/5)`),
    );
    const review = WELCOME_SEQUENCE_CONTENT["weekly-review"];
    expect(review.cta.href).toBe(
      `${appUrl}/?settings=notifications&focus=weekly-reflection`,
    );
    expect(review.paragraphs.join(" ")).toContain("Sunday at 10:30 a.m.");
    expect(review.paragraphs.join(" ")).toContain("press Space");
  });

  it("opens Settings > Billing from the trial-ending email", () => {
    expect(WELCOME_SEQUENCE_CONTENT["trial-ending"]?.cta.href).toBe(
      `${appUrl}/?settings=billing`,
    );
  });

  it("quotes the monthly price from the billing plan in the card-less trial-ending email", () => {
    const body =
      WELCOME_SEQUENCE_CONTENT["trial-ending-cardless"].paragraphs.join(" ");
    expect(body).toContain(
      `${displayPrice()} a ${BILLING_PLAN.DISPLAY_PRICE.interval}`,
    );
  });

  it("distinguishes free Calendar from paid Meetings access in both trial reminders", () => {
    const cardless =
      WELCOME_SEQUENCE_CONTENT["trial-ending-cardless"].paragraphs.join(" ");
    expect(cardless).toContain(
      "Compass Calendar is free, and you can keep using and editing it.",
    );
    expect(cardless).toContain(
      "Your free meeting types remain available if your booking page is otherwise ready.",
    );
    expect(cardless).toContain("New paid bookings may pause");
    expect(cardless).toContain("You will not be charged automatically.");

    const card = WELCOME_SEQUENCE_CONTENT["trial-ending"].paragraphs.join(" ");
    expect(card).toContain("continue your Pro subscription");
    expect(card).toContain("Compass Calendar stays free.");
  });

  it("encourages checking guest availability before sharing without submitting payment", () => {
    const share = WELCOME_SEQUENCE_CONTENT["meet-share"].paragraphs.join(" ");
    expect(share).toContain("check that guests can see the times you expect");
    const noBookings =
      WELCOME_SEQUENCE_CONTENT["meet-no-bookings"].paragraphs.join(" ");
    expect(noBookings).toContain("without submitting a booking or payment");
    expect(noBookings).toContain("send the link to one client");
  });

  it("never links to a /settings path", () => {
    for (const entry of Object.values(WELCOME_SEQUENCE_CONTENT)) {
      expect(entry.cta.href).not.toContain("/settings");
    }
  });
});
