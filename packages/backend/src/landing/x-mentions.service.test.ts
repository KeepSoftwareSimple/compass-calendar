import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

const usage = new Map<string, { count: number; alerted?: number[] }>();
mock.module("@backend/common/services/mongo.service", () => ({
  default: {
    publicStat: {
      findOne: ({ _id }: { _id: string }) =>
        Promise.resolve(usage.get(_id) ?? null),
      findOneAndUpdate: (
        { _id }: { _id: string },
        { $inc }: { $inc: { count: number } },
      ) => {
        const row = usage.get(_id) ?? { count: 0 };
        row.count += $inc.count;
        usage.set(_id, row);
        return Promise.resolve({ _id, ...row });
      },
      updateOne: (
        { _id }: { _id: string },
        { $addToSet }: { $addToSet: { alerted: number } },
      ) => {
        const row = usage.get(_id) ?? { count: 0 };
        row.alerted = [...(row.alerted ?? []), $addToSet.alerted];
        usage.set(_id, row);
        return Promise.resolve();
      },
    },
  },
}));

const sent: { to: string; subject: string }[] = [];
mock.module("@backend/email/providers/email.client", () => ({
  buildEmailProvider: () => ({
    send: (message: { to: string; subject: string }) => {
      sent.push(message);
      return Promise.resolve();
    },
  }),
}));

const CONFIG = {
  X_API_KEY: "key",
  X_API_SECRET: "secret",
  X_ACCESS_TOKEN: "12345-token",
  X_ACCESS_TOKEN_SECRET: "token-secret",
  X_ALERT_EMAIL: "owner@example.com",
  X_MONTHLY_POST_CAP: 5000,
  EMAIL_PROVIDER: "resend",
};
mock.module("@backend/common/constants/config.constants", () => ({ CONFIG }));

const {
  cachedXMentions,
  pollXMentions,
  resetXMentionsForTests,
  xAccountId,
  X_MENTIONS_PAGE,
} = await import("@backend/landing/x-mentions.service");

const now = new Date("2026-12-25T12:00:00Z");
const page = (ids: string[]) =>
  new Response(
    JSON.stringify({
      data: ids.map((id) => ({
        id,
        text: `post ${id}`,
        created_at: now.toISOString(),
      })),
      meta: { newest_id: ids[0] },
    }),
  );

describe("x-mentions.service", () => {
  beforeEach(() => {
    usage.clear();
    sent.length = 0;
    CONFIG.X_API_KEY = "key";
    CONFIG.X_MONTHLY_POST_CAP = 5000;
    resetXMentionsForTests();
  });
  afterEach(() => mock.restore());

  it("reads the account id from the access token", () => {
    expect(xAccountId("12345-abc")).toBe("12345");
    expect(xAccountId("abc")).toBeUndefined();
  });

  it("stays off without keys", async () => {
    CONFIG.X_API_KEY = "";
    const fetcher = spyOn(globalThis, "fetch");
    await pollXMentions(now);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("asks only for newer posts and keeps the newest first", async () => {
    const fetcher = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(page(["2", "1"]))
      .mockResolvedValueOnce(page(["3"]));
    await pollXMentions(now);
    await pollXMentions(now);
    const second = String(fetcher.mock.calls[1][0]);
    expect(second).toContain("/2/users/12345/mentions");
    expect(second).toContain("since_id=2");
    expect(cachedXMentions().map((post) => post.id)).toEqual(["3", "2", "1"]);
    expect(usage.get("xMentionReads:2026-12")?.count).toBe(3);
  });

  it("stops before the monthly cap and emails the owner at half and at the cap", async () => {
    CONFIG.X_MONTHLY_POST_CAP = 40;
    const ids = (from: number) =>
      Array.from({ length: X_MENTIONS_PAGE }, (_, i) => String(from - i));
    const fetcher = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(page(ids(100)))
      .mockResolvedValueOnce(page(ids(200)));
    await pollXMentions(now);
    expect(sent.map((m) => m.subject)).toEqual([
      "X mentions: half of this month's read cap used",
    ]);
    await pollXMentions(now);
    await pollXMentions(now);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(usage.get("xMentionReads:2026-12")?.count).toBe(40);
    expect(sent.at(-1)?.subject).toBe(
      "X mentions paused: monthly read cap reached",
    );
    expect(sent.every((m) => m.to === "owner@example.com")).toBe(true);
  });
});
