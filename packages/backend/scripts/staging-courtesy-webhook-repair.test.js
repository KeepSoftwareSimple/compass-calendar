import { ensureStagingBillingEvents } from "./staging-courtesy-webhook-repair.js";
import { test } from "bun:test";
import assert from "node:assert/strict";

const required = [
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_succeeded",
];
const key = "sk_test_fixture";
const target = {
  id: "ed_test_fixture",
  type: "webhook_endpoint",
  status: "enabled",
  livemode: false,
  event_payload: "snapshot",
  events_from: ["@self"],
  snapshot_api_version: "2026-12-16.endive",
  webhook_endpoint: {
    url: "https://staging.compasscalendar.com/api/billing/webhook/stripe",
  },
  enabled_events: [
    "checkout.session.completed",
    "customer.subscription.updated",
  ],
};

function mock(list = [target], fresh = target, nextPage = null) {
  const writes = [];
  let after = fresh;
  return {
    writes,
    api: {
      async list(params) {
        assert.deepEqual(params, {
          limit: 100,
          include: ["webhook_endpoint.url"],
        });
        return { data: list, next_page_url: nextPage };
      },
      async retrieve(id) {
        assert.equal(id, target.id);
        return after;
      },
      async update(id, params) {
        writes.push({ id, params });
        after = { ...fresh, enabled_events: params.enabled_events };
        return after;
      },
    },
  };
}

test("only adds missing platform billing events to existing staging destination", async () => {
  const { api, writes } = mock([
    target,
    { ...target, id: "ed_test_connect", events_from: ["@accounts"] },
    { ...target, id: "ed_test_disabled", status: "disabled" },
  ]);
  const result = await ensureStagingBillingEvents(key, api);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0], {
    id: target.id,
    params: {
      enabled_events: [...new Set([...target.enabled_events, ...required])],
      include: ["webhook_endpoint.url"],
    },
  });
  assert.equal(result.id, target.id);
});

test("no mutation when all required events or wildcard already enabled", async () => {
  for (const enabled_events of [required, ["*"]]) {
    const covered = { ...target, enabled_events };
    const { api, writes } = mock([covered], covered);
    await ensureStagingBillingEvents(key, api);
    assert.equal(writes.length, 0);
  }
});

test("fails closed on live key, wrong endpoint, ambiguous/paged list or changed scope", async () => {
  const cases = [
    ["sk_live_fixture", mock()],
    [key, mock([{ ...target, livemode: true }])],
    [
      key,
      mock([
        {
          ...target,
          webhook_endpoint: {
            url: "https://compasscalendar.com/api/billing/webhook/stripe",
          },
        },
      ]),
    ],
    [key, mock([{ ...target, event_payload: "thin" }])],
    [key, mock([{ ...target, events_from: ["@accounts"] }])],
    [key, mock([target, { ...target, id: "ed_test_duplicate" }])],
    [key, mock([target], target, "has-next")],
    [key, mock([target], { ...target, status: "disabled" })],
  ];
  for (const [credential, { api, writes }] of cases) {
    await assert.rejects(ensureStagingBillingEvents(credential, api));
    assert.equal(writes.length, 0);
  }
});
