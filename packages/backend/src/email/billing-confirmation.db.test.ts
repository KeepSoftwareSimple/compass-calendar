import { ObjectId } from "mongodb";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { enqueueBillingConfirmation } from "@backend/email/billing-confirmation";
import { EmailDispatchService } from "@backend/email/email-dispatch.service";
import * as emailClient from "@backend/email/providers/email.client";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

describe("billing confirmation delivery", () => {
  const original = { ...CONFIG };
  const userId = new ObjectId();
  const send = mock(async () => ({ messageId: "billing-message" }));

  beforeAll(() => setupTestDb(import.meta.url));
  afterAll(cleanupTestDb);
  beforeEach(async () => {
    await cleanupCollections();
    send.mockClear();
    Object.assign(CONFIG, { EMAIL_PROVIDER: "log", EMAIL_ALLOWLIST: [] });
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    await mongoService.user.insertOne({
      _id: userId,
      email: "leaving@example.com",
      firstName: "Leaving",
      lastName: "User",
      name: "Leaving User",
      locale: "en",
      billing: {
        subscriptionStatus: "active",
        cancelAtPeriodEnd: true,
        currentPeriodEnd: new Date("2027-01-05T00:00:00Z"),
      },
    });
  });
  afterEach(() => {
    Object.assign(CONFIG, original);
    mock.restore();
  });

  it("sends the cancel confirmation with a request for feedback", async () => {
    await enqueueBillingConfirmation(userId, "canceled");
    await new EmailDispatchService().dispatchDue();

    expect(send).toHaveBeenCalledTimes(1);
    const payload = send.mock.calls[0]?.[0] as {
      to?: string;
      subject?: string;
      text?: string;
      html?: string;
    };
    expect(payload.to).toBe("leaving@example.com");
    expect(payload.subject).toBe("Your Compass subscription won't renew");
    expect(payload.text).toMatch(/^Hey Leaving,/);
    expect(payload.text).toContain("January 5, 2027");
    expect(payload.text).toContain("what made you decide to cancel?");
    expect(payload.text).toMatch(/\n\nTyler$/);
    expect(payload.html).not.toContain("<a ");
    expect((await mongoService.emailSend.findOne({ userId }))?.status).toBe(
      "sent",
    );
  });

  it("cancels the email when the user resumed before it went out", async () => {
    await enqueueBillingConfirmation(userId, "canceled");
    await mongoService.user.updateOne(
      { _id: userId },
      { $set: { "billing.cancelAtPeriodEnd": false } },
    );
    await new EmailDispatchService().dispatchDue();

    expect(send).not.toHaveBeenCalled();
    expect((await mongoService.emailSend.findOne({ userId }))?.status).toBe(
      "canceled",
    );
  });
});
