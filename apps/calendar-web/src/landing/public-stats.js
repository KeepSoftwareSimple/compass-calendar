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
    readPublicStats,
    schedulePublicStatsPrefetch,
    resetPublicStatsClientForTests,
  };
}
