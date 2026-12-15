const FIRST_CODE_LOCAL = { year: 2021, month: 1, day: 1 };

/** Local-calendar days since Feb 1, 2021 (landing copy anchor). */
export function daysSinceFirstCode(
  now = new Date(),
  { year, month, day } = FIRST_CODE_LOCAL,
) {
  const start = new Date(year, month, day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today - start) / 86_400_000);
}

export function formatFirstCodeDaysLine(days = daysSinceFirstCode()) {
  return `${days.toLocaleString("en-US")} days since the first line of code (Feb 1, 2021)`;
}

function formatCountLine(value, suffix) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? `${value.toLocaleString("en-US")} ${suffix}`
    : null;
}

export function formatPublicStatsOutput(stats, now = new Date()) {
  const daysLine = formatFirstCodeDaysLine(daysSinceFirstCode(now));
  const signupsLine = formatCountLine(
    stats?.signups,
    "people have signed up for Compass",
  );
  const eventsLine = formatCountLine(
    stats?.events,
    "events processed by Compass",
  );
  if (!signupsLine || !eventsLine) {
    return ["Stats unavailable.", daysLine].join("\n");
  }
  return [signupsLine, eventsLine, daysLine].join("\n");
}

let prefetchedStats;
let prefetchPromise;

export function resetPublicStatsClientForTests() {
  prefetchedStats = undefined;
  prefetchPromise = undefined;
}

async function fetchPublicStats(apiBase) {
  const url = `${apiBase.replace(/\/+$/, "")}/public/stats`;
  try {
    const response = await fetch(url, {
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (typeof data?.signups !== "number" || typeof data?.events !== "number") {
      return null;
    }
    return { signups: data.signups, events: data.events };
  } catch {
    return null;
  }
}

function startPrefetch(apiBase) {
  if (prefetchPromise) return prefetchPromise;
  prefetchPromise = fetchPublicStats(apiBase).then((result) => {
    prefetchedStats = result;
    return result;
  });
  return prefetchPromise;
}

/** Once per page load: load stats when the browser is idle. */
export function schedulePublicStatsPrefetch(apiBase) {
  const run = () => {
    startPrefetch(apiBase);
  };
  if (typeof globalThis.requestIdleCallback === "function") {
    globalThis.requestIdleCallback(run, { timeout: 2000 });
  } else {
    setTimeout(run, 0);
  }
}

/** Stats for the landing terminal: memory if prefetched, otherwise wait on the in-flight fetch. */
export async function readPublicStats(apiBase) {
  if (prefetchedStats !== undefined) {
    return prefetchedStats;
  }
  return startPrefetch(apiBase);
}

if (typeof globalThis !== "undefined") {
  globalThis.__compassPublicStats = {
    formatPublicStatsOutput,
    readPublicStats,
    schedulePublicStatsPrefetch,
    resetPublicStatsClientForTests,
  };
}
