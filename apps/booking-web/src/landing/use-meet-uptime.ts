import {
  type MeetUptime,
  meetUptimeFromFeed,
} from "@booking-web/landing/meet-uptime";
import { useEffect, useState } from "react";

/** Public status page for this deployment, or empty where there is none. */
export const MEET_STATUS_PAGE_URL = (
  process.env.COMPASS_STATUS_PAGE_URL ?? ""
).replace(/\/$/, "");

/**
 * The measured record, or null while loading, without a status page, or when
 * the feed can't be read. A failure stays quiet: the section simply shows no
 * live numbers rather than an error on a marketing page.
 */
export function useMeetUptime(): MeetUptime | null {
  const [uptime, setUptime] = useState<MeetUptime | null>(null);

  useEffect(() => {
    if (!MEET_STATUS_PAGE_URL) return;
    const controller = new AbortController();
    fetch(`${MEET_STATUS_PAGE_URL}/index.json`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((feed) => setUptime(meetUptimeFromFeed(feed)))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return uptime;
}
