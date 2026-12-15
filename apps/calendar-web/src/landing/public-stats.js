const refreshInterval = 600_000;

export function createPublicStatsReader(apiBase) {
  let cached;
  let nextCheck = 0;
  let pending;
  const url = `${apiBase.replace(/\/+$/, "")}/public/stats`;

  async function load() {
    try {
      const response = await fetch(url, {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return null;
      const data = await response.json();
      if (
        typeof data?.signups !== "number" ||
        typeof data?.events !== "number"
      ) {
        return null;
      }
      return { signups: data.signups, events: data.events };
    } catch {
      return null;
    }
  }

  return async () => {
    if (pending) return pending;
    if (Date.now() < nextCheck && cached !== undefined) {
      return cached;
    }
    nextCheck = Date.now() + refreshInterval;
    pending = load().then((result) => {
      cached = result;
      pending = undefined;
      return cached;
    });
    return pending;
  };
}
