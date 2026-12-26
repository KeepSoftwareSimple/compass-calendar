import { UserDriver } from "@backend/__tests__/drivers/user.driver";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import * as billingGuard from "@backend/billing/billing.guard";
import { deriveBillingStatus } from "@backend/billing/services/billing.service";
import {
  accessAllowsPaidBookings,
  resolveMeetAccess,
} from "@backend/booking/services/booking-readiness";
import * as meetPaymentHost from "@backend/booking/services/meet-payment-host.service";
import {
  getMeetPaymentTrialStatus,
  MEET_PAYMENT_TRIAL_ENDING_STEP,
  startMeetPaymentTrial,
} from "@backend/booking/services/meet-payment-trial.service";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { eventMutationError } from "@backend/event/event.error";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

const DAY_MS = 86_400_000;

describe("Meetings-only paid booking trial", () => {
  const providerBefore = CONFIG.EMAIL_PROVIDER;
  beforeAll(async () => {
    await setupTestDb(import.meta.url);
  });
  beforeEach(async () => {
    mock.restore();
    await cleanupCollections();
    CONFIG.EMAIL_PROVIDER = "log";
  });
  afterAll(async () => {
    mock.restore();
    CONFIG.EMAIL_PROVIDER = providerBefore;
    await cleanupTestDb();
  });

  it("starts once when Stripe is ready, stamps a full 30 days and queues exactly one 7-day notice without granting Calendar writes", async () => {
    const user = await UserDriver.createUser();
    await mongoService.user.updateOne(
      { _id: user._id },
      { $unset: { billing: "" } },
    );
    const stripe = spyOn(
      meetPaymentHost,
      "meetHostPaymentsStatus",
    ).mockResolvedValue("not_connected");
    spyOn(billingGuard, "assertBillingAllowsWrites").mockRejectedValue(
      eventMutationError(
        "BILLING_REQUIRED",
        "Calendar writes require a subscription.",
      ),
    );
    expect(await getMeetPaymentTrialStatus(user._id)).toEqual({
      state: "available",
    });
    await expect(startMeetPaymentTrial(user._id)).rejects.toMatchObject({
      bookingCode: "PAYMENT_UNAVAILABLE",
    });
    expect(
      (await mongoService.user.findOne({ _id: user._id }))?.meetPaymentTrial,
    ).toBeUndefined();
    stripe.mockResolvedValue("ready");
    const started = await Promise.all([
      startMeetPaymentTrial(user._id),
      startMeetPaymentTrial(user._id),
    ]);
    expect(started[0]).toEqual(started[1]);
    expect(started[0]?.state).toBe("active");
    const saved = await mongoService.user.findOne({ _id: user._id });
    expect(saved?.billing).toBeUndefined();
    expect(deriveBillingStatus(saved?.billing).isReadOnly).toBe(true);
    const trial = saved?.meetPaymentTrial;
    if (!trial) throw new Error("Expected a stored trial");
    expect(trial.endsAt.getTime() - trial.startedAt.getTime()).toBe(
      30 * DAY_MS,
    );
    const reminders = await mongoService.emailSend
      .find({ userId: user._id, stepKey: MEET_PAYMENT_TRIAL_ENDING_STEP })
      .toArray();
    expect(reminders).toHaveLength(1);
    expect(reminders[0]?.sendAt.getTime()).toBe(
      trial.endsAt.getTime() - 7 * DAY_MS,
    );
    expect(await resolveMeetAccess(user._id)).toBe("payments_trial");
    expect(accessAllowsPaidBookings(await resolveMeetAccess(user._id))).toBe(
      true,
    );
    // At the exact end, access is read-only again; retrying start cannot extend it.
    await mongoService.user.updateOne(
      { _id: user._id },
      { $set: { "meetPaymentTrial.endsAt": new Date() } },
    );
    expect(await resolveMeetAccess(user._id)).toBe("free");
    await expect(startMeetPaymentTrial(user._id)).rejects.toMatchObject({
      bookingCode: "BILLING_REQUIRED",
    });
    expect(
      await mongoService.emailSend.countDocuments({
        userId: user._id,
        stepKey: MEET_PAYMENT_TRIAL_ENDING_STEP,
      }),
    ).toBe(1);
  });

  it("does not start an unverified account or a former subscriber", async () => {
    const owner = await UserDriver.createUser({ withGoogle: false });
    await mongoService.user.updateOne(
      { _id: owner._id },
      { $unset: { emailConfirmedAt: "" } },
    );
    const stripe = spyOn(
      meetPaymentHost,
      "meetHostPaymentsStatus",
    ).mockResolvedValue("ready");
    expect(await getMeetPaymentTrialStatus(owner._id)).toEqual({
      state: "unavailable",
    });
    await expect(startMeetPaymentTrial(owner._id)).rejects.toMatchObject({
      bookingCode: "BILLING_REQUIRED",
    });
    expect(stripe).not.toHaveBeenCalled();
    await mongoService.user.updateOne(
      { _id: owner._id },
      {
        $set: {
          emailConfirmedAt: new Date(),
          billing: {
            subscriptionStatus: "canceled",
            stripeSubscriptionId: "sub_old",
          },
        },
      },
    );
    expect(await getMeetPaymentTrialStatus(owner._id)).toEqual({
      state: "unavailable",
    });
    await expect(startMeetPaymentTrial(owner._id)).rejects.toMatchObject({
      bookingCode: "BILLING_REQUIRED",
    });
    expect(stripe).not.toHaveBeenCalled();
  });
});
