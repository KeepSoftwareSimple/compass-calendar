import { ObjectId } from "mongodb";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { mockEnv } from "@backend/__tests__/helpers/mock.setup";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { confirmEmail } from "@backend/email/email-confirmation";
import { ensureEmailIndexes } from "@backend/email/email-indexes";
import {
  cardlessTrialEndingSendAt,
  WELCOME_SEQUENCE,
} from "@backend/email/welcome-sequence";
import { enrollWelcomeSequenceForNewUser } from "@backend/email/welcome-sequence.enrollment";
import userService from "@backend/user/services/user.service";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "bun:test";

describe("welcome sequence enrollment", () => {
  const originalProvider = CONFIG.EMAIL_PROVIDER;
  const originalProfile = CONFIG.EMAIL_SCHEDULE_PROFILE;
  const originalSyntheticBases = [...CONFIG.SYNTHETIC_JOURNEY_EMAILS];

  beforeAll(async () => {
    await setupTestDb(import.meta.url);
    await ensureEmailIndexes();
  });

  beforeEach(() => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_SCHEDULE_PROFILE = "fast";
  });

  afterEach(async () => {
    CONFIG.EMAIL_PROVIDER = originalProvider;
    CONFIG.EMAIL_SCHEDULE_PROFILE = originalProfile;
    CONFIG.SYNTHETIC_JOURNEY_EMAILS = originalSyntheticBases;
    await cleanupCollections();
  });

  afterAll(cleanupTestDb);

  const google = { googleId: "google-sub-1", picture: "" };

  it("enrolls one row per step for a new signup inside the auth transaction", async () => {
    const userId = new ObjectId().toString();
    const session = await mongoService.startSession();

    try {
      await session.withTransaction(async (session) => {
        const result = await userService.upsertUserFromAuth(
          {
            userId,
            email: "new-signup@example.com",
            name: "New Signup",
            google,
          },
          session,
        );
        expect(result.isNewUser).toBe(true);
      });
    } finally {
      await session.endSession();
    }

    const rows = await mongoService.emailSend
      .find({ userId: new ObjectId(userId) })
      .sort({ sendAt: 1 })
      .toArray();
    expect(rows).toHaveLength(WELCOME_SEQUENCE.length);
  });

  it("commits a verified signup with billing and email enabled without duplicating the trial reminder", async () => {
    using _env = mockEnv({
      STRIPE_SECRET_KEY: "rk_test_123",
      STRIPE_WEBHOOK_SECRET: "whsec_test",
      STRIPE_PRICE_ID: "price_test",
      STRIPE_PUBLISHABLE_KEY: "pk_test_123",
      BILLING_ENFORCEMENT: true,
    });
    const userId = new ObjectId();
    const session = await mongoService.startSession();
    try {
      await session.withTransaction(async (session) => {
        const result = await userService.upsertUserFromAuth(
          {
            userId: userId.toHexString(),
            email: "new-billing-signup@example.com",
            name: "New Billing Signup",
            google,
          },
          session,
        );
        expect(result.isNewUser).toBe(true);
      });
    } finally {
      await session.endSession();
    }

    const user = await mongoService.user.findOne({ _id: userId });
    expect(user?.billing?.subscriptionStatus).toBe("trialing");
    const calendar = await mongoService.calendar.findOne({
      userId,
      "source.provider": "local",
    });
    expect(calendar?.access).toBe("owner");

    const rows = await mongoService.emailSend.find({ userId }).toArray();
    expect(rows).toHaveLength(WELCOME_SEQUENCE.length);
    const reminders = rows.filter(
      (row) => row.stepKey === "trial-ending-cardless",
    );
    expect(reminders).toHaveLength(1);
    // Billing has the real trial expiry. A later welcome enrollment (including
    // the fast test schedule) must not overwrite its reminder.
    expect(reminders[0]?.sendAt).toEqual(
      cardlessTrialEndingSendAt(user!.billing!.trialEndsAt!),
    );
  });

  it("does not enroll rows for an existing signup", async () => {
    const userId = new ObjectId().toString();
    await userService.upsertUserFromAuth({
      userId,
      email: "returning@example.com",
      name: "Returning User",
      google,
    });

    await userService.upsertUserFromAuth({
      userId,
      email: "returning@example.com",
      name: "Returning User",
      google,
    });

    const count = await mongoService.emailSend.countDocuments({
      userId: new ObjectId(userId),
    });
    expect(count).toBe(WELCOME_SEQUENCE.length);
  });

  it("waits for a password signup to confirm, then enrolls once from that moment", async () => {
    const userId = new ObjectId().toString();
    const result = await userService.upsertUserFromAuth({
      userId,
      email: "typed-into-the-form@example.com",
      name: "Password Signup",
    });
    expect(result.isNewUser).toBe(true);
    const _id = new ObjectId(userId);
    expect(await mongoService.emailSend.countDocuments({ userId: _id })).toBe(
      0,
    );

    const confirmedAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    expect(await confirmEmail(_id, confirmedAt)).toBe("confirmed");
    expect(await confirmEmail(_id, new Date())).toBe("already_confirmed");

    const rows = await mongoService.emailSend
      .find({ userId: _id })
      .sort({ sendAt: 1 })
      .toArray();
    expect(rows).toHaveLength(WELCOME_SEQUENCE.length);
    expect(rows[0]?.sendAt.getTime()).toBe(confirmedAt.getTime());
    const user = await mongoService.user.findOne({ _id });
    expect(user?.emailConfirmedAt?.getTime()).toBe(confirmedAt.getTime());
  });

  it("reports an unknown user when confirming", async () => {
    expect(await confirmEmail(new ObjectId())).toBe("not_found");
  });

  it("does not enroll synthetic journey signups", async () => {
    const userId = new ObjectId().toString();
    const result = await userService.upsertUserFromAuth({
      userId,
      email: "runner+journey1@compasscaltest.invalid",
      name: "Journey Bot",
    });
    expect(result.isNewUser).toBe(true);
    expect(result.user.isSynthetic).toBe(true);

    const count = await mongoService.emailSend.countDocuments({
      userId: new ObjectId(userId),
    });
    expect(count).toBe(0);
  });

  it("does not enroll prod journey plus-tagged signups configured in SYNTHETIC_JOURNEY_EMAILS", async () => {
    CONFIG.SYNTHETIC_JOURNEY_EMAILS = [
      "lance.essert+prod-journey-google@gmail.com",
      "lance.essert+prod-journey-microsoft@gmail.com",
      "lance.essert+prod-journey-apple@gmail.com",
    ];
    const userId = new ObjectId().toString();
    const result = await userService.upsertUserFromAuth({
      userId,
      email: "lance.essert+prod-journey-google+journey1730123456789@gmail.com",
      name: "Prod Journey Bot",
    });
    expect(result.isNewUser).toBe(true);
    expect(result.user.isSynthetic).toBe(true);

    const count = await mongoService.emailSend.countDocuments({
      userId: new ObjectId(userId),
    });
    expect(count).toBe(0);
  });

  it("does not enroll keepsoftwaresimple.com signups", async () => {
    const userId = new ObjectId().toString();
    const result = await userService.upsertUserFromAuth({
      userId,
      email: "founder@keepsoftwaresimple.com",
      name: "Founder",
    });
    expect(result.isNewUser).toBe(true);
    expect(result.user.isSynthetic).toBe(true);

    const count = await mongoService.emailSend.countDocuments({
      userId: new ObjectId(userId),
    });
    expect(count).toBe(0);
  });

  it("does not enroll when called for a password user that has not confirmed", async () => {
    const userId = new ObjectId();
    await mongoService.user.insertOne({
      _id: userId,
      email: "unverified@example.com",
      firstName: "Unverified",
      lastName: "Person",
      name: "Unverified Person",
      locale: "en",
      signedUpAt: new Date(),
      lastLoggedInAt: new Date(),
    });
    await enrollWelcomeSequenceForNewUser(userId, new Date(), true, undefined);
    expect(await mongoService.emailSend.countDocuments({ userId })).toBe(0);
  });

  it("is a no-op when email is disabled", async () => {
    CONFIG.EMAIL_PROVIDER = undefined;
    const userId = new ObjectId();
    await enrollWelcomeSequenceForNewUser(userId, new Date(), true, undefined);

    const count = await mongoService.emailSend.countDocuments({ userId });
    expect(count).toBe(0);
  });
});
