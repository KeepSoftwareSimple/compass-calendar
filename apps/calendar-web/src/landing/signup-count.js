const refreshInterval = 600_000;

export function formatSignupCountLine(count) {
  const value =
    typeof count === "number" && Number.isFinite(count) && count >= 0
      ? count.toLocaleString("en-US")
      : null;
  return value === null
    ? "Signup count unavailable."
    : `${value} people have signed up for Compass`;
}

export function createSignupCountReader(apiBase) {
  let cached;
  let nextCheck = 0;
  let pending;
  const url = `${apiBase.replace(/\/+$/, "")}/public/signup-count`;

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
      return typeof data?.count === "number" ? data.count : null;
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
