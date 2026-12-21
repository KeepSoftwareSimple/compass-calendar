/**
 * Booking-page uptime as an outside monitor measured it, read from the public
 * Better Stack status page feed (`<status page>/index.json`). The figure is
 * Better Stack's own `availability`, so it matches the status page a visitor
 * clicks through to. Only when a monitor lacks that field do we work it out
 * from the daily history, leaving out days the monitor didn't watch.
 */

/** The monitors a guest's booking page depends on: page, page data, API. */
const BOOKING_MONITORS = ["Meet", "Meet profile", "API"] as const;

const DAY_SECONDS = 86_400;

interface StatusHistoryDay {
  day?: unknown;
  status?: unknown;
  downtime_duration?: unknown;
}

interface StatusFeed {
  data?: { attributes?: { aggregate_state?: unknown } };
  included?: Array<{
    type?: unknown;
    attributes?: {
      public_name?: unknown;
      availability?: unknown;
      status_history?: unknown;
    };
  }>;
}

export type MeetServiceState =
  | "operational"
  | "degraded"
  | "downtime"
  | "maintenance";

export interface MeetUptime {
  state: MeetServiceState | null;
  /** Lowest uptime of the booking monitors, as a fraction from 0 to 1. */
  uptime: number;
  /** Days the monitors were watching, up to 90. */
  days: number;
}

const SERVICE_STATES: ReadonlySet<string> = new Set([
  "operational",
  "degraded",
  "downtime",
  "maintenance",
]);

const monitoredDays = (history: unknown): StatusHistoryDay[] =>
  (Array.isArray(history) ? (history as StatusHistoryDay[]) : []).filter(
    (day) =>
      typeof day?.status === "string" &&
      day.status !== "not_monitored" &&
      typeof day.downtime_duration === "number",
  );

/** Null when the feed has none of the booking monitors or no watched days. */
export function meetUptimeFromFeed(feed: unknown): MeetUptime | null {
  const parsed = feed as StatusFeed | null;
  const resources = (Array.isArray(parsed?.included) ? parsed.included : [])
    .filter((item) => item?.type === "status_page_resource")
    .filter((item) =>
      (BOOKING_MONITORS as readonly unknown[]).includes(
        item.attributes?.public_name,
      ),
    );

  let uptime = 1;
  let days = 0;
  for (const resource of resources) {
    const watched = monitoredDays(resource.attributes?.status_history);
    if (watched.length === 0) continue;
    const availability = resource.attributes?.availability;
    const downtime = watched.reduce(
      (total, day) => total + Math.max(0, day.downtime_duration as number),
      0,
    );
    const measured =
      typeof availability === "number" && Number.isFinite(availability)
        ? availability
        : 1 - downtime / (watched.length * DAY_SECONDS);
    uptime = Math.min(uptime, measured);
    days = Math.max(days, watched.length);
  }
  if (days === 0) return null;

  const aggregate = parsed?.data?.attributes?.aggregate_state;
  return {
    state:
      typeof aggregate === "string" && SERVICE_STATES.has(aggregate)
        ? (aggregate as MeetServiceState)
        : null,
    uptime: Math.max(0, uptime),
    days,
  };
}

/**
 * Rounded down, never up, so the page never claims more than was measured:
 * 0.99604 reads "99.6%", 0.99999 reads "99.99%", and only a perfect record
 * reads "100%".
 */
export function formatUptimePercent(uptime: number): string {
  if (uptime >= 1) return "100%";
  const hundredths = Math.floor(uptime * 10_000) / 100;
  return `${hundredths.toFixed(2).replace(/\.?0+$/, "")}%`;
}
