const refreshInterval = 600_000;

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
    return ["Stats unavailable.", "Stats unavailable.", daysLine].join("\n");
  }
  return [signupsLine, eventsLine, daysLine].join("\n");
}

/** @deprecated Use {@link createPublicStatsReader}. */
export const formatSignupCountLine = (count) =>
  formatCountLine(count, "people have signed up for Compass") ??
  "Signup count unavailable.";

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
