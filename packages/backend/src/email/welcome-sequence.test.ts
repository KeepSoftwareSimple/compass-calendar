import { ObjectId } from "mongodb";
import {
  buildWelcomeEnrollmentRows,
  cardlessTrialEndingSendAt,
  computeSendAt,
  type EmailStep,
  findWelcomeStep,
  isCardlessTrialEndingSoon,
  WELCOME_SEQUENCE,
  type WelcomeSequenceUser,
} from "@backend/email/welcome-sequence";
import { describe, expect, it } from "bun:test";

describe("welcome sequence scheduling", () => {
  const signedUpAt = new Date("2026-01-01T12:00:00.000Z");

  it("builds one queued row per step for a new signup", () => {
    const userId = new ObjectId();
    const rows = buildWelcomeEnrollmentRows(userId, signedUpAt, "real");

    expect(rows).toHaveLength(WELCOME_SEQUENCE.length);
    expect(rows.map((row) => row.stepKey)).toEqual(
      WELCOME_SEQUENCE.map((step) => step.key),
    );
    for (const row of rows) {
      expect(row._id).toBe(`${userId.toHexString()}:${row.stepKey}`);
      expect(row.status).toBe("queued");
      expect(row.sequence).toBe("welcome");
    }
  });

  it("sends one tip a day for the first five days, starting at signup", () => {
    const tips = WELCOME_SEQUENCE.slice(0, 5);
    expect(tips.map((step) => step.key)).toEqual([
      "cmd-k",
      "shortcut-list",
      "jump-around",
      "adjusting-times",
      "roundup",
    ]);
    expect(
      tips.map((step) => computeSendAt(signedUpAt, step, "real").toISOString()),
    ).toEqual([
      "2026-01-01T12:00:00.000Z",
      "2026-01-02T12:00:00.000Z",
      "2026-01-03T12:00:00.000Z",
      "2026-01-04T12:00:00.000Z",
      "2026-01-05T12:00:00.000Z",
    ]);
  });

  it("finishes onboarding with a review on day 5", () => {
    const review = findWelcomeStep("weekly-review");
    expect(review?.delayDays).toBe(5);
    expect(computeSendAt(signedUpAt, review!, "real").toISOString()).toBe(
      "2026-01-06T12:00:00.000Z",
    );
  });

  it("spaces fast profile sendAt values by minutes", () => {
    const welcome = computeSendAt(signedUpAt, WELCOME_SEQUENCE[0]!, "fast");
    const shortcuts = computeSendAt(signedUpAt, WELCOME_SEQUENCE[1]!, "fast");

    expect(welcome.toISOString()).toBe("2026-01-01T12:00:00.000Z");
    expect(shortcuts.toISOString()).toBe("2026-01-01T12:01:00.000Z");
  });

  it("schedules trial-ending on day 5", () => {
    const step = findWelcomeStep("trial-ending");
    expect(step?.delayDays).toBe(5);
    const sendAt = computeSendAt(signedUpAt, step!, "real");
    expect(sendAt.toISOString()).toBe("2026-01-06T12:00:00.000Z");
  });

  it("skips trial-ending for active subscribers and accounts without a Stripe subscription", () => {
    const step = findWelcomeStep("trial-ending");
    expect(step?.skipIf?.({})).toBe(true);
    expect(
      step?.skipIf?.({
        billing: { subscriptionStatus: "awaiting_checkout" },
      }),
    ).toBe(true);
    expect(
      step?.skipIf?.({
        billing: {
          subscriptionStatus: "trialing",
          stripeSubscriptionId: "sub_1",
        },
      }),
    ).toBe(false);
    expect(
      step?.skipIf?.({
        billing: {
          subscriptionStatus: "active",
          stripeSubscriptionId: "sub_1",
        },
      }),
    ).toBe(true);
  });
  it("sends the card-less trial-ending email only in the last days of a card-less trial", () => {
    const now = new Date("2026-01-06T12:00:00.000Z");
    const endsIn = (days: number) =>
      new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    expect(
      isCardlessTrialEndingSoon(
        { subscriptionStatus: "trialing", trialEndsAt: endsIn(2) },
        now,
      ),
    ).toBe(true);
    expect(
      isCardlessTrialEndingSoon(
        { subscriptionStatus: "trialing", trialEndsAt: endsIn(5) },
        now,
      ),
    ).toBe(false);
    expect(
      isCardlessTrialEndingSoon(
        { subscriptionStatus: "trialing", trialEndsAt: endsIn(-1) },
        now,
      ),
    ).toBe(false);
    expect(
      isCardlessTrialEndingSoon(
        {
          subscriptionStatus: "trialing",
          stripeSubscriptionId: "sub_1",
          trialEndsAt: endsIn(2),
        },
        now,
      ),
    ).toBe(false);
    expect(
      isCardlessTrialEndingSoon(
        { subscriptionStatus: "awaiting_checkout" },
        now,
      ),
    ).toBe(false);
    expect(findWelcomeStep("trial-ending-cardless")?.skipIf?.({})).toBe(true);
  });

  it("schedules the card-less trial-ending email two days before the trial ends", () => {
    expect(
      cardlessTrialEndingSendAt(
        new Date("2026-01-08T12:00:00.000Z"),
      ).toISOString(),
    ).toBe("2026-01-06T12:00:00.000Z");
  });
});

describe("Compass Meetings steps", () => {
  const step = (key: string) => {
    const found = WELCOME_SEQUENCE.find((s) => s.key === key);
    if (!found) throw new Error(`missing step ${key}`);
    return found as EmailStep;
  };
  const skips = (key: string, user: WelcomeSequenceUser) =>
    step(key).skipIf?.(user) ?? false;

  const calendarOnly: WelcomeSequenceUser = {};
  const savedOff: WelcomeSequenceUser = {
    meet: { enabled: false, bookings: 0 },
  };
  const liveNoBookings: WelcomeSequenceUser = {
    meet: { enabled: true, bookings: 0 },
  };
  const liveBooked: WelcomeSequenceUser = {
    meet: { enabled: true, bookings: 1 },
  };

  it("keeps keyboard tips for calendar users and drops them for Meet hosts", () => {
    expect(skips("shortcut-list", calendarOnly)).toBe(false);
    expect(skips("shortcut-list", liveNoBookings)).toBe(true);
    expect(skips("cmd-k", liveNoBookings)).toBe(false);
  });

  it("sends Meet steps only to hosts they fit", () => {
    expect(skips("meet-share", calendarOnly)).toBe(true);
    expect(skips("meet-share", liveNoBookings)).toBe(false);

    expect(skips("meet-turn-on", calendarOnly)).toBe(true);
    expect(skips("meet-turn-on", savedOff)).toBe(false);
    expect(skips("meet-turn-on", liveNoBookings)).toBe(true);

    expect(skips("meet-no-bookings", liveNoBookings)).toBe(false);
    expect(skips("meet-no-bookings", liveBooked)).toBe(true);
    expect(skips("meet-no-bookings", savedOff)).toBe(true);

    expect(skips("meet-check-in", liveBooked)).toBe(false);
    expect(skips("meet-check-in", savedOff)).toBe(true);
  });

  it("sends the card-less trial-ending email only to Meetings hosts", () => {
    const billing = {
      subscriptionStatus: "trialing" as const,
      trialEndsAt: new Date(Date.now() + 2 * 86_400_000),
    };
    expect(skips("trial-ending-cardless", { billing })).toBe(true);
    expect(skips("trial-ending-cardless", { ...savedOff, billing })).toBe(
      false,
    );
  });
});
