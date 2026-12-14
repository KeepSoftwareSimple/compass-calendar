import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";

const countDocuments = mock(() => Promise.resolve(0));

mock.module("@backend/common/services/mongo.service", () => ({
  default: {
    user: { countDocuments },
  },
}));

const { getLifetimeSignupCount, resetSignupCountCacheForTests } = await import(
  "@backend/landing/signup-count.service"
);

describe("signup-count.service", () => {
  afterEach(() => {
    resetSignupCountCacheForTests();
    countDocuments.mockReset();
    countDocuments.mockImplementation(() => Promise.resolve(0));
  });

  it("counts every user document with no filter", async () => {
    countDocuments.mockResolvedValue(1073);
    expect(await getLifetimeSignupCount()).toBe(1073);
    expect(countDocuments).toHaveBeenCalledWith({});
  });

  it("caches the count in memory for ten minutes", async () => {
    const clock = spyOn(Date, "now").mockReturnValue(0);
    countDocuments.mockResolvedValue(7);
    try {
      expect(await getLifetimeSignupCount()).toBe(7);
      clock.mockReturnValue(9 * 60_000);
      expect(await getLifetimeSignupCount()).toBe(7);
      expect(countDocuments).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(10 * 60_000);
      countDocuments.mockResolvedValue(8);
      expect(await getLifetimeSignupCount()).toBe(8);
      expect(countDocuments).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });
});
