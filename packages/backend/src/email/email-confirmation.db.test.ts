import { ObjectId } from "mongodb";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import mongoService from "@backend/common/services/mongo.service";
import {
  ownsEmail,
  verifiedSignupCountFilter,
} from "@backend/email/email-confirmation";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";

/**
 * `ownsEmail` gates welcome email sending; `verifiedSignupCountFilter` is the
 * same rule as a Mongo query, because a predicate cannot run inside
 * `countDocuments`. Two implementations of one rule can disagree, so every
 * account shape below is run through both and the verdicts must match.
 */
const ACCOUNT_SHAPES: Array<{
  label: string;
  user: Record<string, unknown>;
}> = [
  {
    label: "unconfirmed password signup",
    user: {},
  },
  {
    label: "confirmed password signup",
    user: { emailConfirmedAt: new Date("2026-12-01T00:00:00.000Z") },
  },
  {
    label: "google signin",
    user: { google: { googleId: "g-1", picture: "not provided" } },
  },
  {
    label: "apple identity",
    user: {
      identities: [
        {
          provider: "apple",
          subjectId: "a-1",
          email: "person@icloud.com",
          linkedAt: new Date("2026-12-01T00:00:00.000Z"),
        },
      ],
    },
  },
  {
    label: "empty identities array",
    user: { identities: [] },
  },
  {
    label: "google slot with an empty googleId",
    user: { google: { googleId: "", picture: "not provided" } },
  },
  {
    label: "null emailConfirmedAt",
    user: { emailConfirmedAt: null },
  },
];

describe("verifiedSignupCountFilter", () => {
  beforeAll(async () => {
    await setupTestDb(import.meta.url);
  });

  afterEach(async () => {
    await cleanupCollections();
  });

  afterAll(async () => {
    await cleanupTestDb();
  });

  it.each(ACCOUNT_SHAPES)(
    "agrees with ownsEmail for a $label",
    async ({ user }) => {
      const _id = new ObjectId();
      await mongoService.user.insertOne({
        _id,
        email: "person@example.com",
        name: "Person",
        ...user,
      } as never);

      const counted = await mongoService.user.countDocuments({
        _id,
        ...verifiedSignupCountFilter(),
      });

      expect(counted === 1).toBe(ownsEmail(user as never));
    },
  );

  it("counts every account ownsEmail accepts and no others", async () => {
    await mongoService.user.insertMany(
      ACCOUNT_SHAPES.map(({ user }, index) => ({
        _id: new ObjectId(),
        email: `person-${index}@example.com`,
        name: "Person",
        ...user,
      })) as never,
    );

    const expected = ACCOUNT_SHAPES.filter(({ user }) =>
      ownsEmail(user as never),
    ).length;

    expect(
      await mongoService.user.countDocuments(verifiedSignupCountFilter()),
    ).toBe(expected);
  });
});
