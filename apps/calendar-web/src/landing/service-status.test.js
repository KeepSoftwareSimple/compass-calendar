import {
  createStatusReader,
  formatStatusReport,
  serviceStatus,
} from "@web/landing/service-status";
import { expect, spyOn, test } from "bun:test";

function feed(aggregate_state, ...statuses) {
  return {
    data: { attributes: { aggregate_state } },
    included: statuses.map((status) => ({
      type: "status_page_resource",
      attributes: { public_name: "Meet", status },
    })),
  };
}

test("a reachable calendar cannot hide a broken Meet link", () => {
  expect(
    serviceStatus(feed("operational", "operational", "downtime")).label,
  ).toBe("Meet offline");
  expect(serviceStatus(feed("degraded", "degraded")).label).toBe(
    "Meet degraded",
  );
  expect(serviceStatus(feed("downtime", "degraded", "downtime")).label).toBe(
    "Service disruption",
  );
});

test("reports online only for monitored and operational resources", () => {
  expect(serviceStatus(feed("operational", "operational")).label).toBe(
    "Systems online",
  );
  for (const payload of [
    null,
    {},
    feed("operational"),
    feed("operational", "not_monitored"),
  ]) {
    expect(serviceStatus(payload).label).toBe("Service status");
  }
  expect(serviceStatus(feed("maintenance", "maintenance")).label).toBe(
    "Maintenance",
  );
});

test("prints individual service states including missing measurements", () => {
  const snapshot = serviceStatus({
    data: { attributes: { aggregate_state: "degraded" } },
    included: [
      {
        type: "status_page_resource",
        attributes: { public_name: "Calendar", status: "operational" },
      },
      {
        type: "status_page_resource",
        attributes: { public_name: "Meet", status: "degraded" },
      },
      {
        type: "status_page_resource",
        attributes: { public_name: "Sync", status: "not_monitored" },
      },
    ],
  });
  expect(formatStatusReport(snapshot)).toBe(
    "Meet degraded\nCalendar  online\nMeet      degraded\nSync      unknown",
  );
  expect(formatStatusReport(serviceStatus(null))).toBe(
    "Live status unavailable.",
  );
});

test("shares in-flight readings and rate-limits retries after failure", async () => {
  const clock = spyOn(Date, "now").mockReturnValue(1000);
  let finish;
  const request = spyOn(globalThis, "fetch").mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  try {
    const read = createStatusReader("https://status.example/index.json");
    const first = read();
    const second = read();
    expect(request).toHaveBeenCalledTimes(1);
    finish(Response.json(feed("operational", "operational")));
    expect((await first).state).toBe("operational");
    expect(await second).toBe(await first);
    clock.mockReturnValue(180999);
    expect(await read()).toBe(await first);
    expect(request).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(181000);
    request.mockRejectedValue(new Error("offline"));
    expect((await read()).state).toBe("unknown");
    expect((await read()).services).toEqual([]);
    expect(request).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(361000);
    request.mockResolvedValue(
      Response.json(feed("operational", "operational"), {
        headers: { age: "361" },
      }),
    );
    expect((await read()).state).toBe("unknown");
    clock.mockReturnValue(541000);
    request.mockResolvedValue(
      Response.json(feed("operational", "operational")),
    );
    expect((await read()).state).toBe("operational");
  } finally {
    request.mockRestore();
    clock.mockRestore();
  }
});
