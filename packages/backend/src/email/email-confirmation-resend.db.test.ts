import { ObjectId } from "mongodb";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { mockEnv } from "@backend/__tests__/helpers/mock.setup";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import * as emailConfirmation from "@backend/email/email-confirmation";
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
    const send = spyOn(
      emailConfirmation,
      "sendEmailConfirmation",
    ).mockResolvedValue(undefined);

    expect(await emailConfirmation.resendEmailConfirmationForUser(_id)).toEqual(
      {
        status: "sent",
      },
    );
    expect(send).toHaveBeenCalledTimes(1);
    send.mockRestore();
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
});
