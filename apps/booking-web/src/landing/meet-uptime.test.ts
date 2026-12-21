import {
  formatUptimePercent,
  meetUptimeFromFeed,
} from "@booking-web/landing/meet-uptime";
import { describe, expect, it } from "bun:test";

const resource = (
  name: string,
  history: Array<{ status: string; downtime_duration: number }>,
  availability?: number,
) => ({
  type: "status_page_resource",
  attributes: {
    public_name: name,
    ...(availability === undefined ? {} : { availability }),
    status_history: history.map((day, index) => ({
      day: `2026-12-${String(index + 1).padStart(2, "0")}`,
      ...day,
    })),
  },
});

const up = { status: "operational", downtime_duration: 0 };
const unwatched = { status: "not_monitored", downtime_duration: 0 };

describe("meetUptimeFromFeed", () => {
  it("uses the worst booking monitor over the days it was watched", () => {
    const uptime = meetUptimeFromFeed({
      data: { attributes: { aggregate_state: "operational" } },
      included: [
        resource("Meet", [
          unwatched,
          up,
          { status: "downtime", downtime_duration: 8_640 },
        ]),
        resource("API", [unwatched, up, up]),
        resource("Homepage", [
          { status: "downtime", downtime_duration: 86_400 },
        ]),
      ],
    });

    expect(uptime).toEqual({ state: "operational", uptime: 0.95, days: 2 });
  });

  it("uses Better Stack's own availability so it matches the status page", () => {
    const uptime = meetUptimeFromFeed({
      data: { attributes: { aggregate_state: "operational" } },
      included: [
        resource(
          "Meet",
          [up, { status: "downtime", downtime_duration: 3_468 }],
          0.996201,
        ),
        resource("API", [up, up], 1),
        resource("Homepage", [up, up], 0.933348),
      ],
    });

    expect(uptime).toEqual({
      state: "operational",
      uptime: 0.996201,
      days: 2,
    });
    expect(formatUptimePercent(uptime?.uptime ?? 0)).toBe("99.62%");
  });

  it("returns null when no booking monitor has been watched", () => {
    expect(
      meetUptimeFromFeed({ included: [resource("Meet", [unwatched])] }),
    ).toBeNull();
    expect(meetUptimeFromFeed(null)).toBeNull();
    expect(meetUptimeFromFeed({ included: "nope" })).toBeNull();
  });

  it("leaves an unknown overall state out instead of guessing", () => {
    expect(
      meetUptimeFromFeed({
        data: { attributes: { aggregate_state: "something-new" } },
        included: [resource("Meet", [up])],
      })?.state,
    ).toBeNull();
  });
});

describe("formatUptimePercent", () => {
  it("rounds down so it never overstates", () => {
    expect(formatUptimePercent(0.996044)).toBe("99.6%");
    expect(formatUptimePercent(0.99999)).toBe("99.99%");
    expect(formatUptimePercent(0.95)).toBe("95%");
    expect(formatUptimePercent(1)).toBe("100%");
  });
});
