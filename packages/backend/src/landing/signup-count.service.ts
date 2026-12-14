import mongoService from "@backend/common/services/mongo.service";

const CACHE_TTL_MS = 10 * 60_000;

export interface PublicLandingStats {
  signups: number;
  events: number;
}

let cachedStats: PublicLandingStats | undefined;
let cachedAt = 0;

export function resetSignupCountCacheForTests(): void {
  cachedStats = undefined;
  cachedAt = 0;
}

async function loadPublicLandingStats(): Promise<PublicLandingStats> {
  const [signups, events] = await Promise.all([
    mongoService.user.countDocuments({}),
    mongoService.event.countDocuments({}),
  ]);
  return { signups, events };
}

/** Cached user and event collection sizes for the landing terminal. */
export async function getPublicLandingStats(): Promise<PublicLandingStats> {
  const now = Date.now();
  if (cachedStats !== undefined && now - cachedAt < CACHE_TTL_MS) {
    return cachedStats;
  }
  cachedStats = await loadPublicLandingStats();
  cachedAt = now;
  return cachedStats;
}

/** @deprecated Use {@link getPublicLandingStats}; kept for GET /api/public/signup-count. */
export async function getLifetimeSignupCount(): Promise<number> {
  return (await getPublicLandingStats()).signups;
}
