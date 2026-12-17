import { ObjectId } from "mongodb";
import { BaseDriver } from "@backend/__tests__/drivers/base.driver";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { mockEnv } from "@backend/__tests__/helpers/mock.setup";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import * as emailConfirmation from "@backend/email/email-confirmation";
import * as emailClient from "@backend/email/providers/email.client";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  spyOn,
} from "bun:test";

describe("resendEmailConfirmationForUser", () => {
  beforeAll(async () => {
    await setupTestDb(import.meta.url);
  });

  afterEach(async () => {
    await cleanupCollections();
    CONFIG.EMAIL_ALLOWLIST = [];
  });

  afterAll(async () => {
    await cleanupTestDb();
  });

  it("returns already_confirmed when the address is owned", async () => {
    using _env = mockEnv({ EMAIL_PROVIDER: "log" });
    const _id = new ObjectId();
    await mongoService.user.insertOne({
      _id,
      email: "owner@example.com",
      name: "Owner",
      emailConfirmedAt: new Date(),
    } as never);
    const send = spyOn(
      emailConfirmation,
      "sendEmailConfirmation",
    ).mockResolvedValue(undefined);

    expect(await emailConfirmation.resendEmailConfirmationForUser(_id)).toEqual(
      {
        status: "already_confirmed",
      },
    );
    expect(send).not.toHaveBeenCalled();
    send.mockRestore();
  });

  it("sends when the password account is still unconfirmed", async () => {
    using _env = mockEnv({ EMAIL_PROVIDER: "log" });
    const _id = new ObjectId();
    await mongoService.user.insertOne({
      _id,
      email: "new@example.com",
      name: "New",
      firstName: "New",
    } as never);
    const sent: string[] = [];
    const provider = spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send: async (input: { to: string }) => {
        sent.push(input.to);
        return { messageId: "m" };
      },
      verifyWebhook: () => [],
    } as never);
    using _secret = mockEnv({
      EMAIL_UNSUBSCRIBE_SECRET: "test-unsubscribe-secret",
    });

    expect(await emailConfirmation.resendEmailConfirmationForUser(_id)).toEqual(
      {
        status: "sent",
      },
    );
    expect(sent).toEqual(["new@example.com"]);
    provider.mockRestore();
  });

  it("refuses synthetic journey inboxes", async () => {
    using _env = mockEnv({
      EMAIL_PROVIDER: "log",
      SYNTHETIC_JOURNEY_EMAILS: ["journey@compasscaltest.invalid"],
    });
    const _id = new ObjectId();
    await mongoService.user.insertOne({
      _id,
      email: "journey@compasscaltest.invalid",
      name: "Journey",
      isSynthetic: true,
    } as never);

    expect(await emailConfirmation.resendEmailConfirmationForUser(_id)).toEqual(
      {
        status: "delivery_unavailable",
      },
    );
  });

  it("refuses addresses outside the allowlist", async () => {
    using _env = mockEnv({ EMAIL_PROVIDER: "log" });
    CONFIG.EMAIL_ALLOWLIST = ["allowed@example.com"];
    const _id = new ObjectId();
    await mongoService.user.insertOne({
      _id,
      email: "blocked@example.com",
      name: "Blocked",
    } as never);

    expect(await emailConfirmation.resendEmailConfirmationForUser(_id)).toEqual(
      {
        status: "delivery_unavailable",
      },
    );
  });

  it("uses a fresh idempotency key per resend, never signup's", async () => {
    using _env = mockEnv({
      EMAIL_PROVIDER: "log",
      EMAIL_UNSUBSCRIBE_SECRET: "test-unsubscribe-secret",
    });
    const _id = new ObjectId();
    await mongoService.user.insertOne({
      _id,
      email: "resend@example.com",
      name: "Resend",
      firstName: "Resend",
    } as never);
    const keys: string[] = [];
    const provider = spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send: async (input: { idempotencyKey: string }) => {
        keys.push(input.idempotencyKey);
        return { messageId: "m" };
      },
      verifyWebhook: () => [],
    } as never);

    await emailConfirmation.sendEmailConfirmation(_id, "resend@example.com");
    expect(await emailConfirmation.resendEmailConfirmationForUser(_id)).toEqual(
      { status: "sent" },
    );
    expect(await emailConfirmation.resendEmailConfirmationForUser(_id)).toEqual(
      { status: "sent" },
    );

    expect(keys).toHaveLength(3);
    expect(keys[0]).toBe(`email-confirmation:${_id.toHexString()}`);
    expect(keys[1]).not.toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
    provider.mockRestore();
  });

  it("reports send_failed when the provider rejects the message", async () => {
    using _env = mockEnv({
      EMAIL_PROVIDER: "log",
      EMAIL_UNSUBSCRIBE_SECRET: "test-unsubscribe-secret",
    });
    const _id = new ObjectId();
    await mongoService.user.insertOne({
      _id,
      email: "fail@example.com",
      name: "Fail",
    } as never);
    const provider = spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send: async () => {
        throw new Error("provider down");
      },
      verifyWebhook: () => [],
    } as never);

    expect(await emailConfirmation.resendEmailConfirmationForUser(_id)).toEqual(
      { status: "send_failed" },
    );
    provider.mockRestore();
  });
});

describe("POST /api/email/confirmation/resend", () => {
  const baseDriver = new BaseDriver();

  beforeAll(async () => {
    await setupTestDb(import.meta.url);
    await baseDriver.listen();
  });

  afterEach(async () => {
    await cleanupCollections();
    await mongoService.bookingRateLimit.deleteMany({});
  });

  afterAll(async () => {
    await baseDriver.teardown();
    await cleanupTestDb();
  });

  const post = (userId?: ObjectId) => {
    const req = baseDriver
      .getServer()
      .post("/api/email/confirmation/resend")
      .send({});
    return userId
      ? req.set(
          "Cookie",
          `session=${JSON.stringify({ userId: userId.toHexString() })}`,
        )
      : req;
  };

  it("requires a session", async () => {
    const response = await post();
    expect(response.status).toBe(401);
  });

  it("sends to the signed-in user's own address and rate limits repeats per user", async () => {
    using _env = mockEnv({
      EMAIL_PROVIDER: "log",
      EMAIL_UNSUBSCRIBE_SECRET: "test-unsubscribe-secret",
    });
    const sent: string[] = [];
    const provider = spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send: async (input: { to: string }) => {
        sent.push(input.to);
        return { messageId: "m" };
      },
      verifyWebhook: () => [],
    } as never);
    const a = new ObjectId();
    const b = new ObjectId();
    await mongoService.user.insertMany([
      { _id: a, email: "a@example.com", name: "A" },
      { _id: b, email: "b@example.com", name: "B" },
    ] as never);

    const first = await post(a);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ status: "sent" });

    const second = await post(a);
    expect(second.status).toBe(429);
    expect(second.body).toMatchObject({
      code: "RATE_LIMITED",
      message: "Wait a minute before requesting another confirmation email.",
    });

    // Another user has their own budget.
    const other = await post(b);
    expect(other.status).toBe(200);

    expect(sent).toEqual(["a@example.com", "b@example.com"]);
    provider.mockRestore();
  });

  it("returns already_confirmed for a confirmed account without sending", async () => {
    using _env = mockEnv({ EMAIL_PROVIDER: "log" });
    const provider = spyOn(emailClient, "buildEmailProvider");
    const _id = new ObjectId();
    await mongoService.user.insertOne({
      _id,
      email: "done@example.com",
      name: "Done",
      emailConfirmedAt: new Date(),
    } as never);

    const response = await post(_id);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "already_confirmed" });
    expect(provider).not.toHaveBeenCalled();
    provider.mockRestore();
  });
});
