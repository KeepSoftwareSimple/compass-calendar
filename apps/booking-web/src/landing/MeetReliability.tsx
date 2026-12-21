import {
  formatUptimePercent,
  type MeetServiceState,
  type MeetUptime,
} from "@booking-web/landing/meet-uptime";
import { PixelIcon } from "@booking-web/landing/PixelIcon";
import { MEET_STATUS_PAGE_URL } from "@booking-web/landing/use-meet-uptime";

const STATE_LABELS: Record<MeetServiceState, string> = {
  operational: "All systems operational",
  degraded: "Some services are slow right now",
  downtime: "Some services are down right now",
  maintenance: "Maintenance in progress",
};

/** The measured uptime record, for visitors deciding whether to rely on Meet. */
export function MeetReliability({ uptime }: { uptime: MeetUptime | null }) {
  return (
    <section
      aria-labelledby="meet-reliability-heading"
      className="meet-section"
    >
      <div className="meet-reveal">
        <p className="meet-kicker">Reliability</p>
        <h2 id="meet-reliability-heading" className="meet-h2">
          Your booking page stays up
        </h2>
        <p className="meet-section-lede">
          An outside monitor checks Compass booking pages every 3 minutes,
          around the clock, and publishes every result.
        </p>
      </div>
      <ul className="meet-reliability">
        {uptime ? (
          <li>
            <PixelIcon name="check" scale={2} />
            <span>
              <strong className="meet-reliability-figure">
                {formatUptimePercent(uptime.uptime)} uptime
              </strong>{" "}
              over the last {uptime.days} {uptime.days === 1 ? "day" : "days"}
              {uptime.state ? `. ${STATE_LABELS[uptime.state]} now.` : "."}
            </span>
          </li>
        ) : null}
        <li>
          <PixelIcon name="check" scale={2} />
          <span>
            No double bookings. Every time is checked against your calendar
            before it’s offered, and again before it’s booked.
          </span>
        </li>
      </ul>
      {MEET_STATUS_PAGE_URL ? (
        <p className="meet-fine">
          <a
            className="meet-link c-focus-ring"
            href={MEET_STATUS_PAGE_URL}
            target="_blank"
            rel="noreferrer"
          >
            See the full status history
          </a>
        </p>
      ) : null}
    </section>
  );
}
