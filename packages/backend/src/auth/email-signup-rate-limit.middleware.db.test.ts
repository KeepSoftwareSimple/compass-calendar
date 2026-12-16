import { type Options } from "express-rate-limit";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { ensureBookingIndexes } from "@backend/booking/booking-indexes";
import { createBookingRateLimitStore } from "@backend/booking/booking-rate-limit.store";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "bun:test";

const initStore = (prefix: string, windowMs = 60 * 60 * 1000) => {
  const store = createBookingRateLimitStore(prefix);
  store.init?.({ windowMs } as Options);
  return store;
};

describe("email signup rate limit stores", () => {
  beforeAll(async () => {
    await setupTestDb(import.meta.url);
    await ensureBookingIndexes();
  });

  beforeEach(cleanupCollections);

  afterAll(cleanupTestDb);

  it("shares per-IP signup budgets across store instances", async () => {
    const replicaA = initStore("signup:ip");
    const replicaB = initStore("signup:ip");
    const key = "203.0.113.9";

    for (let index = 0; index < 5; index += 1) {
      await replicaA.increment(key);
    }
    const sixth = await replicaB.increment(key);
    expect(sixth.totalHits).toBe(6);
  });

  it("tracks the global signup budget separately from per-IP", async () => {
    const globalStore = initStore("signup:global");
    const ipStore = initStore("signup:ip");

    expect((await globalStore.increment("global")).totalHits).toBe(1);
    expect((await ipStore.increment("198.51.100.2")).totalHits).toBe(1);
  });
});
