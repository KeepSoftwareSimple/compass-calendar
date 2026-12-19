import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { mockEnv } from "@backend/__tests__/helpers/mock.setup";
import billingService from "@backend/billing/services/billing.service";
import mongoService from "@backend/common/services/mongo.service";
import { confirmEmail } from "@backend/email/email-confirmation";
import userService from "@backend/user/services/user.service";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "bun:test";

const stripeEnforcing = {
  STRIPE_SECRET_KEY: "rk_test_123",
  STRIPE_WEBHOOK_SECRET: "whsec_test",
  STRIPE_PRICE_ID: "price_test",
  STRIPE_PUBLISHABLE_KEY: "pk_test_123",
  BILLING_ENFORCEMENT: true,
};

describe("BillingService (db)", () => {
  beforeAll(async () => {
    await setupTestDb(import.meta.url);
  });
  beforeEach(cleanupCollections);
  afterAll(cleanupTestDb);

  it("throws when the user does not exist", async () => {
    await expect(
      billingService.getStatus(mongoService.objectId().toString()),
    ).rejects.toThrow("User not found");
  });

  it("requires verified email and starts the local trial once across concurrent requests", async () => {
    using _env = mockEnv(stripeEnforcing);
    const _id = mongoService.objectId();
    await mongoService.user.insertOne({
      _id,
      email: "trial-owner@example.com",
      name: "Trial Owner",
      firstName: "Trial",
      lastName: "Owner",
      locale: "en",
    });
    await expect(billingService.startTrial(_id.toString())).rejects.toThrow(
      "Confirm your email",
    );
    await mongoService.user.updateOne(
      { _id },
      { $set: { emailConfirmedAt: new Date() } },
    );
    const [first, second] = await Promise.all([
      billingService.startTrial(_id.toString()),
      billingService.startTrial(_id.toString()),
    ]);
    expect(second).toEqual(first);
    expect(first).toMatchObject({
      subscriptionStatus: "trialing",
      isReadOnly: false,
      isCardlessTrial: true,
    });
    const started = await mongoService.user.findOne({ _id });
    expect(started?.billing?.stripeSubscriptionId).toBeUndefined();
    expect(started?.billing?.stripeCustomerId).toBeUndefined();
    expect(
      started!.billing!.trialEndsAt!.getTime() -
        started!.billing!.trialStartedAt!.getTime(),
    ).toBe(7 * 86_400_000);
    await mongoService.user.updateOne(
      { _id },
      { $set: { "billing.trialEndsAt": new Date("2000-01-08") } },
    );
    expect(await billingService.startTrial(_id.toString())).toMatchObject({
      subscriptionStatus: "expired",
      isReadOnly: true,
    });
    expect(
      (await mongoService.user.findOne({ _id }))?.billing?.subscriptionStatus,
    ).toBe("expired");
  });

  it("starts the trial at sign-up for a verified login and at confirmation for a password account", async () => {
    using _env = mockEnv(stripeEnforcing);
    const googleUserId = mongoService.objectId();
    await userService.upsertUserFromAuth({
      userId: googleUserId.toString(),
      email: "google-signup@example.com",
      name: "Google Signup",
      google: { googleId: "google-signup-sub", picture: "" },
    });
    expect(
      await billingService.getStatus(googleUserId.toString()),
    ).toMatchObject({
      subscriptionStatus: "trialing",
      isReadOnly: false,
      isCardlessTrial: true,
    });

    const passwordUserId = mongoService.objectId();
    await userService.upsertUserFromAuth({
      userId: passwordUserId.toString(),
      email: "password-signup@example.com",
      name: "Password Signup",
    });
    expect(
      await billingService.getStatus(passwordUserId.toString()),
    ).toMatchObject({
      subscriptionStatus: "awaiting_checkout",
      isReadOnly: true,
    });

    await confirmEmail(passwordUserId);
    expect(
      await billingService.getStatus(passwordUserId.toString()),
    ).toMatchObject({
      subscriptionStatus: "trialing",
      isReadOnly: false,
      isCardlessTrial: true,
    });
  });

  it("queues the card-less trial-ending email two days before a late-started trial ends", async () => {
    using _env = mockEnv({ ...stripeEnforcing, EMAIL_PROVIDER: "log" });
    const _id = mongoService.objectId();
    await mongoService.user.insertOne({
      _id,
      email: "late-trial@example.com",
      name: "Late Trial",
      firstName: "Late",
      lastName: "Trial",
      locale: "en",
      emailConfirmedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    const rowId = `${_id.toHexString()}:trial-ending-cardless`;
    const signupSendAt = new Date("2026-01-06T00:00:00.000Z");
    await mongoService.emailSend.insertOne({
      _id: rowId,
      userId: _id,
      sequence: "welcome",
      stepKey: "trial-ending-cardless",
      status: "skipped",
      sendAt: signupSendAt,
      nextAttemptAt: signupSendAt,
      attemptCount: 1,
      lastError: "Step skipped by skipIf",
      providerMessageId: null,
      sentAt: null,
      deliveredAt: null,
      createdAt: signupSendAt,
      updatedAt: signupSendAt,
    });

    await billingService.startTrial(_id.toString());

    const user = await mongoService.user.findOne({ _id });
    const row = await mongoService.emailSend.findOne({ _id: rowId });
    expect(row?.status).toBe("queued");
    expect(row?.sendAt.getTime()).toBe(
      user!.billing!.trialEndsAt!.getTime() - 2 * 86_400_000,
    );
  });

  it("starts a never-trialed verified account's trial when it next opens the app", async () => {
    using _env = mockEnv(stripeEnforcing);
    const verifiedId = mongoService.objectId();
    const unverifiedId = mongoService.objectId();
    await mongoService.user.insertMany([
      {
        _id: verifiedId,
        email: "returning-google@example.com",
        name: "Returning Google",
        firstName: "Returning",
        lastName: "Google",
        locale: "en",
        google: { googleId: "returning-google-sub", picture: "" },
      },
      {
        _id: unverifiedId,
        email: "returning-password@example.com",
        name: "Returning Password",
        firstName: "Returning",
        lastName: "Password",
        locale: "en",
      },
    ]);

    expect(
      await billingService.getStatusForApp(verifiedId.toString()),
    ).toMatchObject({ subscriptionStatus: "trialing", isReadOnly: false });
    expect(
      await billingService.getStatusForApp(unverifiedId.toString()),
    ).toMatchObject({
      subscriptionStatus: "awaiting_checkout",
      isReadOnly: true,
    });
  });

  it("does not start a trial at sign-up when billing is not enforced", async () => {
    using _env = mockEnv({ ...stripeEnforcing, BILLING_ENFORCEMENT: false });
    const userId = mongoService.objectId();
    await userService.upsertUserFromAuth({
      userId: userId.toString(),
      email: "unenforced-signup@example.com",
      name: "Unenforced Signup",
      google: { googleId: "unenforced-sub", picture: "" },
    });
    expect(
      (await mongoService.user.findOne({ _id: userId }))?.billing,
    ).toBeUndefined();
  });

  it("does not replace a Stripe trial or paid account", async () => {
    using _env = mockEnv(stripeEnforcing);
    for (const subscriptionStatus of ["trialing", "active"] as const) {
      const _id = mongoService.objectId();
      const original = {
        subscriptionStatus,
        stripeSubscriptionId: "sub_existing",
        trialStartedAt: new Date("2000-01-01"),
        trialEndsAt: new Date("2000-01-08"),
      };
      await mongoService.user.insertOne({
        _id,
        email: `${subscriptionStatus}@example.com`,
        name: "Existing Customer",
        firstName: "Existing",
        lastName: "Customer",
        locale: "en",
        emailConfirmedAt: new Date(),
        billing: original,
      });
      expect(await billingService.startTrial(_id.toString())).toMatchObject({
        subscriptionStatus,
        isReadOnly: false,
      });
      expect((await mongoService.user.findOne({ _id }))?.billing).toEqual(
        original,
      );
    }
  });

  it("reports compasscaltest.invalid signups as awaiting_checkout when not journey-tagged", async () => {
    using _env = mockEnv(stripeEnforcing);
    const userId = mongoService.objectId();
    await mongoService.user.insertOne({
      _id: userId,
      email: `agent.trial.${Date.now()}@compasscaltest.invalid`,
      name: "Staging Trial",
      firstName: "Staging",
      lastName: "Trial",
      locale: "en",
    });

    const status = await billingService.getStatus(userId.toString());

    expect(status.subscriptionStatus).toBe("awaiting_checkout");
    expect(status.isReadOnly).toBe(true);
  });

  it("reports synthetic journey accounts as awaiting_checkout when journey discount is configured", async () => {
    using _env = mockEnv({
      ...stripeEnforcing,
      SYNTHETIC_JOURNEY_EMAILS: ["runner@example.com"],
      STRIPE_SYNTHETIC_JOURNEY_DISCOUNT_ID: "coupon_synthetic_100",
    });
    const userId = mongoService.objectId();
    await mongoService.user.insertOne({
      _id: userId,
      email: "runner+journey1@example.com",
      name: "Journey Bot",
      firstName: "Journey",
      lastName: "Bot",
      locale: "en",
      isSynthetic: true,
      billing: { subscriptionStatus: "awaiting_checkout" },
    });

    const status = await billingService.getStatus(userId.toString());

    expect(status).toEqual({
      subscriptionStatus: "awaiting_checkout",
      trialEndsAt: null,
      isReadOnly: true,
      cancelAtPeriodEnd: false,
    });
  });

  it("reports synthetic journey accounts as active without touching stored billing", async () => {
    using _env = mockEnv({
      ...stripeEnforcing,
      SYNTHETIC_JOURNEY_EMAILS: ["runner@example.com"],
    });
    const userId = mongoService.objectId();
    await mongoService.user.insertOne({
      _id: userId,
      email: "runner+journey1@example.com",
      name: "Journey Bot",
      firstName: "Journey",
      lastName: "Bot",
      locale: "en",
      isSynthetic: true,
      billing: { subscriptionStatus: "awaiting_checkout" },
    });

    const status = await billingService.getStatus(userId.toString());

    expect(status).toEqual({
      subscriptionStatus: "active",
      trialEndsAt: null,
      isReadOnly: false,
      cancelAtPeriodEnd: false,
    });
  });

  it("reports a bypassed account as active without touching stored billing", async () => {
    using _env = mockEnv({
      ...stripeEnforcing,
      BILLING_BYPASS_EMAILS: ["qa@example.com"],
    });
    const userId = mongoService.objectId();
    await mongoService.user.insertOne({
      _id: userId,
      email: "QA@Example.com",
      name: "QA User",
      firstName: "QA",
      lastName: "User",
      locale: "en",
      billing: { subscriptionStatus: "awaiting_checkout" },
    });

    const status = await billingService.getStatus(userId.toString());

    expect(status).toEqual({
      subscriptionStatus: "active",
      trialEndsAt: null,
      isReadOnly: false,
      cancelAtPeriodEnd: false,
    });

    const stored = await mongoService.user.findOne({ _id: userId });
    expect(stored?.billing?.subscriptionStatus).toBe("awaiting_checkout");
  });

  it("ignores the bypass list where the write guard would not consult it", async () => {
    using _env = mockEnv({
      ...stripeEnforcing,
      BILLING_ENFORCEMENT: false,
      BILLING_BYPASS_EMAILS: ["qa@example.com"],
    });
    const userId = mongoService.objectId();
    await mongoService.user.insertOne({
      _id: userId,
      email: "qa@example.com",
      name: "QA User",
      firstName: "QA",
      lastName: "User",
      locale: "en",
      billing: { subscriptionStatus: "awaiting_checkout" },
    });

    const status = await billingService.getStatus(userId.toString());

    expect(status.subscriptionStatus).toBe("awaiting_checkout");
  });

  it("reports an in-window card-less local trial from stored status", async () => {
    const userId = mongoService.objectId();
    const trialEndsAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    await mongoService.user.insertOne({
      _id: userId,
      email: "local-trial@example.com",
      name: "Local Trial",
      firstName: "Local",
      lastName: "Trial",
      locale: "en",
      billing: {
        subscriptionStatus: "trialing",
        trialStartedAt: new Date(),
        trialEndsAt,
      },
    });

    const status = await billingService.getStatus(userId.toString());

    expect(status).toEqual({
      subscriptionStatus: "trialing",
      trialEndsAt: trialEndsAt.toISOString(),
      isReadOnly: false,
      isCardlessTrial: true,
      cancelAtPeriodEnd: false,
    });
  });

  it("reports expired for a stale card-less local trial and persists the status", async () => {
    const userId = mongoService.objectId();
    const trialEndsAt = new Date("2026-09-22T00:00:00.000Z");
    await mongoService.user.insertOne({
      _id: userId,
      email: "stale-local@example.com",
      name: "Stale",
      firstName: "Stale",
      lastName: "Trial",
      locale: "en",
      billing: {
        subscriptionStatus: "trialing",
        trialStartedAt: new Date("2026-09-15T00:00:00.000Z"),
        trialEndsAt,
      },
    });

    const status = await billingService.getStatus(userId.toString());

    expect(status.subscriptionStatus).toBe("expired");
    expect(status.isReadOnly).toBe(true);
    const stored = await mongoService.user.findOne({ _id: userId });
    expect(stored?.billing?.subscriptionStatus).toBe("expired");
  });
});
