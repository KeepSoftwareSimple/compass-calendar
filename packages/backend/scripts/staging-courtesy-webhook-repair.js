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
class StagingWebhookGuardError extends Error {
  constructor(code) {
    super("staging platform webhook guard failed");
    this.code = code;
  }
}
export function getStagingWebhookGuardCode(error) {
  return error instanceof StagingWebhookGuardError ? error.code : null;
}
const check = (condition, code) => {
  if (!condition) throw new StagingWebhookGuardError(code);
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
    "test-key",
  );
  // Stripe SDK v2 auto-pagination handles nullable or omitted pagination URLs.
  // Reaching the cap is ambiguous: fail without mutations.
  const destinations = await api
    .list({ limit: 100, include: INCLUDE_URL })
    .autoPagingToArray({ limit: 101 });
  check(destinations.length < 101, "incomplete-list");
  const candidates = destinations.filter(matches);
  check(candidates.length === 1, "exact-snapshot-unique");
  const target = candidates[0];
  // Treat the provider ID as opaque, not an inferred mode or scope. Test mode
  // and exact staging @self snapshot scope were checked above and again below.
  check(
    typeof target.id === "string" && /^[A-Za-z0-9_]{1,128}$/.test(target.id),
    "candidate-id",
  );

  // Re-read the exact candidate immediately before changing it. A scope or
  // status change means no write, as do ambiguous or incomplete listings.
  const before = await api.retrieve(target.id, { include: INCLUDE_URL });
  check(before.id === target.id && matches(before), "fresh-exact-snapshot");
  check(validEvents(before.enabled_events), "existing-event-set");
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
  check(after.id === before.id && matches(after), "readback-exact-snapshot");
  check(
    after.snapshot_api_version === before.snapshot_api_version,
    "readback-version",
  );
  check(
    validEvents(after.enabled_events) &&
      after.enabled_events.length === enabledEvents.length &&
      enabledEvents.every((event) => after.enabled_events.includes(event)),
    "readback-event-union",
  );
  return after;
}
