import { Logger } from "@core/logger/winston.logger";

const logger = Logger("compass:uptime");

// Missed pings are themselves an outage signal. Never include the capability URL in logs.
export async function reportUptimeHeartbeat(
  url: string | undefined,
  healthy: boolean,
): Promise<void> {
  if (!url) return;
  try {
    const target = new URL(url);
    if (target.protocol !== "https:") throw new Error("HTTPS required");
    if (!healthy)
      target.pathname = `${target.pathname.replace(/\/$/, "")}/fail`;
    const response = await fetch(target, {
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (!response.ok)
      logger.warn("Uptime heartbeat rejected by monitoring service");
  } catch {
    logger.warn("Uptime heartbeat could not reach monitoring service");
  }
}
