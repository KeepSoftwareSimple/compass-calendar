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

const sent: { subject: string }[] = [];

const CONFIG = {
  X_BEARER_TOKEN: "token",
  X_USERNAME: "CompassCalendar",
  X_ALERT_EMAIL: "owner@example.com",
  X_MONTHLY_POST_CAP: 2000,
  EMAIL_PROVIDER: "resend",
};
mock.module("@backend/common/constants/config.constants", () => ({ CONFIG }));

const {
  cachedXMentions,
  pollXMentions,
  resetXMentionsForTests,
  setXMentionsAlertForTests,
  X_MENTIONS_PAGE,
} = await import("@backend/landing/x-mentions.service");

const now = new Date("2026-12-25T12:00:00Z");
const account = () =>
  new Response(
    JSON.stringify({ data: { id: "12345", username: "CompassCalendar" } }),
  );
const page = (ids: string[]) =>
  new Response(
    JSON.stringify({
      data: ids.map((id) => ({ id, text: `post ${id}` })),
      meta: { newest_id: ids[0] },
    }),
  );

describe("x-mentions.service", () => {
  beforeEach(() => {
    usage.clear();
    sent.length = 0;
    CONFIG.X_BEARER_TOKEN = "token";
    CONFIG.X_MONTHLY_POST_CAP = 2000;
    resetXMentionsForTests();
    setXMentionsAlertForTests((alert) => {
      sent.push(alert);
      return Promise.resolve();
    });
  });
  afterEach(() => mock.restore());

  it("stays off without a token", async () => {
    CONFIG.X_BEARER_TOKEN = "";
    const fetcher = spyOn(globalThis, "fetch");
    await pollXMentions(now);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("looks the account up once, asks only for newer posts and keeps the newest first", async () => {
    const fetcher = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(account())
      .mockResolvedValueOnce(page(["2", "1"]))
      .mockResolvedValueOnce(page(["3"]));
    await pollXMentions(now);
    await pollXMentions(now);
    const urls = fetcher.mock.calls.map(([url]) => String(url));
    expect(urls[0]).toContain("/2/users/by/username/CompassCalendar");
    expect(urls[1]).toContain("/2/users/12345/mentions");
    expect(urls[2]).toContain("since_id=2");
    expect(urls).toHaveLength(3);
    // Ids only: X's embed shows the post, so its text is never kept here.
    expect(cachedXMentions()).toEqual([{ id: "3" }, { id: "2" }, { id: "1" }]);
    // Two posts' worth for the lookup, then three posts.
    expect(usage.get("xMentionReads:2026-12")?.count).toBe(5);
  });

  it("stops before the monthly cap and emails the owner at half and at the cap", async () => {
    CONFIG.X_MONTHLY_POST_CAP = 24;
    const ids = (from: number) =>
      Array.from({ length: X_MENTIONS_PAGE }, (_, i) => String(from - i));
    const fetcher = spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(account())
      .mockResolvedValueOnce(page(ids(100)))
      .mockResolvedValueOnce(page(ids(200)));
    await pollXMentions(now);
    expect(sent.map((m) => m.subject)).toEqual([
      "X mentions: half of this month's read cap used",
    ]);
    await pollXMentions(now);
    await pollXMentions(now);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(usage.get("xMentionReads:2026-12")?.count).toBe(24);
    expect(sent.at(-1)?.subject).toBe(
      "X mentions paused: monthly read cap reached",
    );
  });
});
