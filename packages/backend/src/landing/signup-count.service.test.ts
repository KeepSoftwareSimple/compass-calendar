import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";

const userCountDocuments = mock(() => Promise.resolve(0));
const eventCountDocuments = mock(() => Promise.resolve(0));

mock.module("@backend/common/services/mongo.service", () => ({
  default: {
    user: { countDocuments: userCountDocuments },
    event: { countDocuments: eventCountDocuments },
  },
}));

const {
  getLifetimeSignupCount,
  getPublicLandingStats,
  resetSignupCountCacheForTests,
} = await import("@backend/landing/signup-count.service");

describe("public landing stats service", () => {
  afterEach(() => {
    resetSignupCountCacheForTests();
    userCountDocuments.mockReset();
    eventCountDocuments.mockReset();
    userCountDocuments.mockImplementation(() => Promise.resolve(0));
    eventCountDocuments.mockImplementation(() => Promise.resolve(0));
  });

  it("counts every user and event document with no filter", async () => {
    userCountDocuments.mockResolvedValue(1073);
    eventCountDocuments.mockResolvedValue(5000);
    expect(await getPublicLandingStats()).toEqual({
      signups: 1073,
      events: 5000,
    });
    expect(userCountDocuments).toHaveBeenCalledWith({});
    expect(eventCountDocuments).toHaveBeenCalledWith({});
  });

  it("caches both counts in memory for ten minutes", async () => {
    const clock = spyOn(Date, "now").mockReturnValue(0);
    userCountDocuments.mockResolvedValue(7);
    eventCountDocuments.mockResolvedValue(11);
    try {
      expect(await getPublicLandingStats()).toEqual({ signups: 7, events: 11 });
      clock.mockReturnValue(9 * 60_000);
      expect(await getPublicLandingStats()).toEqual({ signups: 7, events: 11 });
      expect(userCountDocuments).toHaveBeenCalledTimes(1);
      expect(eventCountDocuments).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(10 * 60_000);
      userCountDocuments.mockResolvedValue(8);
      eventCountDocuments.mockResolvedValue(12);
      expect(await getPublicLandingStats()).toEqual({ signups: 8, events: 12 });
      expect(userCountDocuments).toHaveBeenCalledTimes(2);
      expect(eventCountDocuments).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });

  it("exposes signup count alone for the legacy route", async () => {
    userCountDocuments.mockResolvedValue(99);
    eventCountDocuments.mockResolvedValue(1);
    expect(await getLifetimeSignupCount()).toBe(99);
  });
});
