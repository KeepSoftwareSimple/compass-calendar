import { type ObjectId } from "mongodb";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { mockEnv } from "@backend/__tests__/helpers/mock.setup";
import { ensureBillingIndexes } from "@backend/billing/billing-indexes";
import {
  REFERRAL_COUPON_ID,
  REFERRAL_MAX_CREDITS,
  ReferralService,
} from "@backend/billing/referral/referral.service";
import { StripeService } from "@backend/billing/services/stripe.service";
import { stubBillingGateway } from "@backend/billing/services/stripe-billing-gateway.test-helpers";
import mongoService from "@backend/common/services/mongo.service";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from "bun:test";

const stripeConfigured = {
  STRIPE_SECRET_KEY: "rk_test_123",
  STRIPE_WEBHOOK_SECRET: "whsec_test",
  STRIPE_PRICE_ID: "price_test",
  STRIPE_PUBLISHABLE_KEY: "pk_test_123",
  FRONTEND_URL: "https://app.example.com",
} as const;

const coupon = {
  id: REFERRAL_COUPON_ID,
  valid: true,
  amount_off: 799,
  currency: "usd",
};

async function insertUser(
  email: string,
  extra: Record<string, unknown> = {},
): Promise<ObjectId> {
  const _id = mongoService.objectId();
  await mongoService.user.insertOne({
    _id,
    email,
    name: "Test User",
    firstName: "Test",
    lastName: "User",
    locale: "en",
    signedUpAt: new Date(),
    ...extra,
  });
  return _id;
}

function service(overrides: Record<string, unknown> = {}): ReferralService {
  return new ReferralService(
    stubBillingGateway({
      retrieveCoupon: mock(() => Promise.resolve(coupon)),
      ...overrides,
    }),
  );
}

describe("ReferralService", () => {
  beforeAll(async () => {
    await setupTestDb(import.meta.url);
    await ensureBillingIndexes();
  });
  beforeEach(cleanupCollections);
  afterAll(cleanupTestDb);

  it("creates one stable code and link per account", async () => {
    using _env = mockEnv(stripeConfigured);
    const userId = (await insertUser("sharer@example.com")).toHexString();
    const referrals = service();

    const first = await referrals.getSummary(userId);
    const second = await referrals.getSummary(userId);

    expect(first.code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
    expect(second.code).toBe(first.code);
    expect(first.url).toBe(`https://app.example.com/?ref=${first.code}`);
    expect(first.credit).toEqual({ amount: 799, currency: "usd" });
    expect(first.signedUp).toBe(0);
    expect(first.referredDiscountPending).toBe(false);
  });

  it("lets a new account claim a friend's code once", async () => {
    using _env = mockEnv(stripeConfigured);
    const referrerId = await insertUser("sharer@example.com");
    const friendId = await insertUser("friend@example.com");
    const referrals = service();
    const { code } = await referrals.getSummary(referrerId.toHexString());

    expect(await referrals.claim(friendId.toHexString(), code)).toEqual({
      claimed: true,
    });
    expect(
      await referrals.claim(friendId.toHexString(), code.toLowerCase()),
    ).toEqual({ claimed: false, reason: "already_referred" });

    const friend = await mongoService.user.findOne({ _id: friendId });
    expect(friend?.referral?.referredByUserId).toBe(referrerId.toHexString());
    expect(friend?.referral?.referredByCode).toBe(code);
    const summary = await referrals.getSummary(referrerId.toHexString());
    expect(summary.signedUp).toBe(1);
    expect(summary.rewarded).toBe(0);
    expect(
      (await referrals.getSummary(friendId.toHexString()))
        .referredDiscountPending,
    ).toBe(true);
  });

  it("refuses its own code, the same Gmail inbox, and old accounts", async () => {
    using _env = mockEnv(stripeConfigured);
    const referrerId = await insertUser("joe.smith@gmail.com");
    const referrals = service();
    const { code } = await referrals.getSummary(referrerId.toHexString());

    const dotted = await insertUser("j.o.e.smith+2@googlemail.com");
    const old = await insertUser("old@example.com", {
      signedUpAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    });
    const subscribed = await insertUser("paid@example.com", {
      billing: {
        subscriptionStatus: "active",
        stripeSubscriptionId: "sub_1",
      },
    });

    expect(await referrals.claim(referrerId.toHexString(), code)).toEqual({
      claimed: false,
      reason: "own_code",
    });
    expect(await referrals.claim(dotted.toHexString(), code)).toEqual({
      claimed: false,
      reason: "same_person",
    });
    expect(await referrals.claim(old.toHexString(), code)).toEqual({
      claimed: false,
      reason: "not_new",
    });
    expect(await referrals.claim(subscribed.toHexString(), code)).toEqual({
      claimed: false,
      reason: "not_new",
    });
    expect(await referrals.claim(dotted.toHexString(), "ZZZZZZZZ")).toEqual({
      claimed: false,
      reason: "unknown_code",
    });
  });

  it("credits the sharer once, only after a real payment", async () => {
    using _env = mockEnv(stripeConfigured);
    const referrerId = await insertUser("sharer@example.com");
    const friendId = await insertUser("friend@example.com");
    const createCustomer = mock(() => Promise.resolve({ id: "cus_sharer" }));
    const createBalance = mock(() => Promise.resolve({ id: "cbtxn_1" }));
    const referrals = service({
      createCustomer,
      createCustomerBalanceTransaction: createBalance,
    });
    const { code } = await referrals.getSummary(referrerId.toHexString());
    await referrals.claim(friendId.toHexString(), code);

    const free = { id: "in_0", amount_paid: 0, currency: "usd" };
    const paid = { id: "in_1", amount_paid: 799, currency: "usd" };
    expect(
      await referrals.rewardForPaidInvoice(friendId.toHexString(), free),
    ).toBe("skipped");
    expect(createBalance).not.toHaveBeenCalled();

    expect(
      await referrals.rewardForPaidInvoice(friendId.toHexString(), paid),
    ).toBe("credited");
    expect(
      await referrals.rewardForPaidInvoice(friendId.toHexString(), paid),
    ).toBe("skipped");

    expect(createBalance).toHaveBeenCalledTimes(1);
    const [customer, params, options] = (
      createBalance.mock.calls as unknown[][]
    )[0] as [string, { amount: number; currency: string }, unknown];
    expect(customer).toBe("cus_sharer");
    expect(params.amount).toBe(-799);
    expect(params.currency).toBe("usd");
    expect(options).toEqual({
      idempotencyKey: `compass-referral-credit-${friendId.toHexString()}`,
    });
    const sharer = await mongoService.user.findOne({ _id: referrerId });
    expect(sharer?.billing?.stripeCustomerId).toBe("cus_sharer");
    expect(
      (await referrals.getSummary(referrerId.toHexString())).rewarded,
    ).toBe(1);
  });

  it("releases the reward when Stripe fails so a retry can grant it", async () => {
    using _env = mockEnv(stripeConfigured);
    const referrerId = await insertUser("sharer@example.com", {
      billing: { subscriptionStatus: "active", stripeCustomerId: "cus_s" },
    });
    const friendId = await insertUser("friend@example.com");
    const referrals = service({
      createCustomerBalanceTransaction: mock(() =>
        Promise.reject(new Error("stripe down")),
      ),
    });
    const { code } = await referrals.getSummary(referrerId.toHexString());
    await referrals.claim(friendId.toHexString(), code);

    await expect(
      referrals.rewardForPaidInvoice(friendId.toHexString(), {
        id: "in_1",
        amount_paid: 799,
        currency: "usd",
      }),
    ).rejects.toThrow("stripe down");
    const friend = await mongoService.user.findOne({ _id: friendId });
    expect(friend?.referral?.rewardedAt).toBeUndefined();
  });

  it("stops crediting after a year of free months", async () => {
    using _env = mockEnv(stripeConfigured);
    const referrerId = (
      await insertUser("sharer@example.com", {
        billing: { subscriptionStatus: "active", stripeCustomerId: "cus_s" },
      })
    ).toHexString();
    for (let i = 0; i < REFERRAL_MAX_CREDITS; i++) {
      await insertUser(`paid${i}@example.com`, {
        referral: { referredByUserId: referrerId, rewardedAt: new Date() },
      });
    }
    const friendId = await insertUser("late@example.com", {
      referral: { referredByUserId: referrerId, referredByCode: "ABCDEFGH" },
    });
    const createBalance = mock(() => Promise.resolve({ id: "cbtxn" }));
    const referrals = service({
      createCustomerBalanceTransaction: createBalance,
    });

    expect(
      await referrals.rewardForPaidInvoice(friendId.toHexString(), {
        id: "in_1",
        amount_paid: 799,
        currency: "usd",
      }),
    ).toBe("skipped");
    expect(createBalance).not.toHaveBeenCalled();
  });

  it("gives a referred friend the coupon at Checkout unless they typed a code", async () => {
    using _env = mockEnv(stripeConfigured);
    const referrals = service();
    const friendId = await insertUser("friend@example.com", {
      billing: {
        subscriptionStatus: "trialing",
        trialStartedAt: new Date(),
        trialEndsAt: new Date(Date.now() + 86_400_000),
      },
      referral: { referredByUserId: "507f1f77bcf86cd799439011" },
    });
    const sessionsCreate = mock(() =>
      Promise.resolve({ client_secret: "cs_test_1" }),
    );
    const stripeService = new StripeService(
      stubBillingGateway({
        createCustomer: mock(() => Promise.resolve({ id: "cus_friend" })),
        createCheckoutSession: sessionsCreate,
      }),
      referrals,
    );

    await stripeService.createCheckoutSession(friendId.toHexString());

    const args = (sessionsCreate.mock.calls as unknown[][])[0]?.[0] as {
      discounts?: unknown;
      allow_promotion_codes?: boolean;
    };
    expect(args.discounts).toEqual([{ coupon: REFERRAL_COUPON_ID }]);
    expect(args.allow_promotion_codes).toBeUndefined();
  });
});
