import { verifiedSignupCountFilter } from "@core/user/verified-signup.util";
import mongoService from "@backend/common/services/mongo.service";

export const PUBLIC_LANDING_STATS_REFRESH_MS = 10 * 60_000;

/**
 * Early Compass users whose accounts are gone: the 272 people on the old Kit
 * list (which the hourly user sync filled) with no Compass account as of
 * Dec 19, 2026. Tyler confirmed they were early users. None of them has a
 * user row, so nothing is counted twice. Deletions after that bump the
 * `deletedSignups` counter instead, so this number never needs to change.
 */
export const SIGNUPS_DELETED_BEFORE_COUNTER = 272;

export interface PublicLandingStats {
  signups: number;
  events: number;
}

let cachedStats: PublicLandingStats | undefined;
let refreshTimer: ReturnType<typeof setInterval> | undefined;
let refreshInFlight: Promise<void> | undefined;

export function resetPublicStatsCacheForTests(): void {
  cachedStats = undefined;
  refreshInFlight = undefined;
  if (refreshTimer !== undefined) {
    clearInterval(refreshTimer);
    refreshTimer = undefined;
  }
}

/** Bound landing stat scans so a slow Atlas count cannot block deploy health. */
const LANDING_STATS_QUERY_MAX_MS = 60_000;

/**
 * Everyone who ever signed up with an email they own: the accounts that exist
 * now, plus the ones their owners deleted.
 */
async function loadPublicLandingStats(): Promise<PublicLandingStats> {
  const [liveSignups, deletedSignups, events] = await Promise.all([
    mongoService.user.countDocuments(verifiedSignupCountFilter(), {
      maxTimeMS: LANDING_STATS_QUERY_MAX_MS,
    }),
    mongoService.publicStat.findOne(
      { _id: "deletedSignups" },
      { maxTimeMS: LANDING_STATS_QUERY_MAX_MS },
    ),
    mongoService.event.estimatedDocumentCount({
      maxTimeMS: LANDING_STATS_QUERY_MAX_MS,
    }),
  ]);
  return {
    signups:
      liveSignups +
      (deletedSignups?.count ?? 0) +
      SIGNUPS_DELETED_BEFORE_COUNTER,
    events,
  };
}

async function refreshPublicLandingStatsCache(): Promise<void> {
  if (refreshInFlight) {
    await refreshInFlight;
    return;
  }
  refreshInFlight = loadPublicLandingStats()
    .then((stats) => {
      cachedStats = stats;
    })
    .finally(() => {
      refreshInFlight = undefined;
    });
  await refreshInFlight;
}

/** Populate cache before serving traffic; safe to call multiple times. */
export async function warmPublicLandingStatsCache(): Promise<void> {
  await refreshPublicLandingStatsCache();
}

/** Refresh cache on a fixed interval after an initial warm. */
export function startPublicLandingStatsBackgroundRefresh(): void {
  if (refreshTimer !== undefined) return;
  refreshTimer = setInterval(() => {
    void refreshPublicLandingStatsCache();
  }, PUBLIC_LANDING_STATS_REFRESH_MS);
}

export function stopPublicLandingStatsBackgroundRefresh(): void {
  if (refreshTimer === undefined) return;
  clearInterval(refreshTimer);
  refreshTimer = undefined;
}

/** Cached user and event collection sizes for the landing terminal. */
export async function getPublicLandingStats(): Promise<PublicLandingStats> {
  if (cachedStats !== undefined) {
    return cachedStats;
  }
  await refreshPublicLandingStatsCache();
  return cachedStats!;
}
