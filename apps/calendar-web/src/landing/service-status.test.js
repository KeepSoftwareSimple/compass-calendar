import { serviceStatus } from "@web/landing/service-status";
import { expect, test } from "bun:test";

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
