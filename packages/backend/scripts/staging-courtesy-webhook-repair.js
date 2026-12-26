// One-time test-mode webhook coverage repair for hosted courtesy acceptance.
import { createHash } from "node:crypto";

const STAGING_WEBHOOK =
  "https://staging.compasscalendar.com/api/billing/webhook/stripe";
const REQUIRED_EVENTS = [
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_succeeded",
];
const INCLUDE_URL = ["webhook_endpoint.url"];
const check = (condition) => {
  if (!condition) throw Error("staging platform webhook guard failed");
};
const matches = (x) =>
  x.type === "webhook_endpoint" &&
  x.webhook_endpoint?.url === STAGING_WEBHOOK &&
  x.status === "enabled" &&
  x.livemode === false &&
  x.event_payload === "snapshot" &&
  x.events_from?.length === 1 &&
  x.events_from[0] === "@self";
const validEvents = (events) =>
  Array.isArray(events) &&
  events.every((event) => typeof event === "string" && event.length > 0);
const covers = (events) =>
  events.includes("*") ||
  REQUIRED_EVENTS.every((event) => events.includes(event));

export async function ensureStagingBillingEvents(testKey, api) {
  check(
    typeof testKey === "string" && /^(sk|rk)_test_[A-Za-z0-9]+$/.test(testKey),
  );
  const destinations = await api.list({ limit: 100, include: INCLUDE_URL });
  check(destinations.next_page_url === null);
  const candidates = destinations.data.filter(matches);
  check(candidates.length === 1);
  const target = candidates[0];
  check(typeof target.id === "string" && /^ed_[A-Za-z0-9_]+$/.test(target.id));

  // Re-read the exact candidate immediately before changing it. A scope or
  // status change means no write, as do ambiguous or incomplete listings.
  const before = await api.retrieve(target.id, { include: INCLUDE_URL });
  check(before.id === target.id && matches(before));
  check(validEvents(before.enabled_events));
  if (covers(before.enabled_events)) return before;

  const enabledEvents = [
    ...new Set([...before.enabled_events, ...REQUIRED_EVENTS]),
  ];
  const idempotencyKey = `compass-staging-webhook-${createHash("sha256")
    .update(JSON.stringify([before.id, enabledEvents]))
    .digest("hex")}`;
  // Only enabled_events is mutated; do not request or rotate its signing secret,
  // alter its URL/scope/status/API version, or create another destination.
  await api.update(
    before.id,
    { enabled_events: enabledEvents, include: INCLUDE_URL },
    { idempotencyKey },
  );
  const after = await api.retrieve(before.id, { include: INCLUDE_URL });
  check(after.id === before.id && matches(after));
  check(after.snapshot_api_version === before.snapshot_api_version);
  check(
    validEvents(after.enabled_events) &&
      after.enabled_events.length === enabledEvents.length &&
      enabledEvents.every((event) => after.enabled_events.includes(event)),
  );
  return after;
}
