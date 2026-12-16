import { verifiedSignupCountFilter } from "@core/user/verified-signup.util";
import { afterEach, describe, expect, it, jest, mock } from "bun:test";

const userCountDocuments = mock(() => Promise.resolve(0));
const eventEstimatedDocumentCount = mock(() => Promise.resolve(0));

mock.module("@backend/common/services/mongo.service", () => ({
  default: {
    user: { countDocuments: userCountDocuments },
    event: { estimatedDocumentCount: eventEstimatedDocumentCount },
  },
}));

const {
  getPublicLandingStats,
  resetPublicStatsCacheForTests,
  warmPublicLandingStatsCache,
  startPublicLandingStatsBackgroundRefresh,
  stopPublicLandingStatsBackgroundRefresh,
  PUBLIC_LANDING_STATS_REFRESH_MS,
} = await import("@backend/landing/public-stats.service");

describe("public-stats.service", () => {
  afterEach(() => {
    jest.useRealTimers();
    stopPublicLandingStatsBackgroundRefresh();
    resetPublicStatsCacheForTests();
    userCountDocuments.mockReset();
    eventEstimatedDocumentCount.mockReset();
    userCountDocuments.mockImplementation(() => Promise.resolve(0));
    eventEstimatedDocumentCount.mockImplementation(() => Promise.resolve(0));
  });

  it("uses exact user countDocuments and estimated event count", async () => {
    userCountDocuments.mockResolvedValue(1073);
    eventEstimatedDocumentCount.mockResolvedValue(500_000);
    await warmPublicLandingStatsCache();
    expect(await getPublicLandingStats()).toEqual({
      signups: 1073,
      events: 500_000,
    });
    expect(userCountDocuments).toHaveBeenCalledWith(
      verifiedSignupCountFilter(),
      {
        maxTimeMS: 60_000,
      },
    );
    expect(eventEstimatedDocumentCount).toHaveBeenCalledWith({
      maxTimeMS: 60_000,
    });
    expect(userCountDocuments).toHaveBeenCalledTimes(1);
    expect(eventEstimatedDocumentCount).toHaveBeenCalledTimes(1);
  });

  it("serves cached stats without another Mongo round trip", async () => {
    userCountDocuments.mockResolvedValue(7);
    eventEstimatedDocumentCount.mockResolvedValue(11);
    await warmPublicLandingStatsCache();
    expect(await getPublicLandingStats()).toEqual({ signups: 7, events: 11 });
    expect(await getPublicLandingStats()).toEqual({ signups: 7, events: 11 });
    expect(userCountDocuments).toHaveBeenCalledTimes(1);
    expect(eventEstimatedDocumentCount).toHaveBeenCalledTimes(1);
  });

  it("refreshes cache in the background on the refresh interval", async () => {
    jest.useFakeTimers();
    userCountDocuments.mockResolvedValue(1);
    eventEstimatedDocumentCount.mockResolvedValue(2);
    await warmPublicLandingStatsCache();
    userCountDocuments.mockResolvedValue(9);
    eventEstimatedDocumentCount.mockResolvedValue(10);
    startPublicLandingStatsBackgroundRefresh();
    jest.advanceTimersByTime(PUBLIC_LANDING_STATS_REFRESH_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(await getPublicLandingStats()).toEqual({ signups: 9, events: 10 });
    expect(userCountDocuments).toHaveBeenCalledTimes(2);
    expect(eventEstimatedDocumentCount).toHaveBeenCalledTimes(2);
  });
});
