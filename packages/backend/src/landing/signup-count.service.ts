import mongoService from "@backend/common/services/mongo.service";

const CACHE_TTL_MS = 10 * 60_000;

let cachedCount: number | undefined;
let cachedAt = 0;

export function resetSignupCountCacheForTests(): void {
  cachedCount = undefined;
  cachedAt = 0;
}

/** Every document in the user collection: all accounts ever created. */
export async function getLifetimeSignupCount(): Promise<number> {
  const now = Date.now();
  if (cachedCount !== undefined && now - cachedAt < CACHE_TTL_MS) {
    return cachedCount;
  }
  const count = await mongoService.user.countDocuments({});
  cachedCount = count;
  cachedAt = now;
  return count;
}
