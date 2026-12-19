import {
  deliverMeetHostNudge,
  selectMeetHostNudge,
} from "./meet-host-nudge.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

const from = new Date("2026-12-01T00:00:00Z");
const past = new Date("2026-12-02T00:00:00Z");
const now = new Date("2026-12-03T00:00:00Z");
const policy = { enabled: true, enrollFrom: from, now };
const draft = {
  email: "fake@example.test",
  emailVerified: true,
  optedIn: true,
  suppressed: false,
  active: true,
  synthetic: false,
  firstSavedDraftAt: past,
  firstPublishedAt: null,
  pageState: "draft",
  shareEvidence: "unknown",
  hasBooking: false,
  bookingUrl: null,
} as const;
const published = {
  ...draft,
  firstPublishedAt: past,
  pageState: "published",
  shareEvidence: "not-shared",
  bookingUrl: "https://example.test/book/host",
} as const;

test("nudges are off by default and require verified affirmative consent", () => {
  assert.equal(
    selectMeetHostNudge(draft, { ...policy, enabled: undefined }),
    null,
  );
  assert.equal(selectMeetHostNudge(null, policy), null);
  assert.equal(selectMeetHostNudge({ ...draft, active: false }, policy), null);
  assert.equal(
    selectMeetHostNudge({ ...draft, emailVerified: false }, policy),
    null,
  );
  assert.equal(selectMeetHostNudge({ ...draft, optedIn: false }, policy), null);
  assert.equal(
    selectMeetHostNudge({ ...draft, synthetic: true }, policy),
    null,
  );
  assert.equal(
    selectMeetHostNudge({ ...draft, suppressed: true }, policy),
    null,
  );
});

test("no backfill, early or stale email, or draft email after publish", () => {
  assert.equal(selectMeetHostNudge(draft, policy), "resume-draft");
  assert.equal(
    selectMeetHostNudge({ ...draft, firstSavedDraftAt: new Date(0) }, policy),
    null,
  );
  assert.equal(selectMeetHostNudge(draft, { ...policy, now: past }), null);
  assert.equal(
    selectMeetHostNudge(draft, { ...policy, now: new Date("2026-12-09") }),
    null,
  );
  assert.equal(
    selectMeetHostNudge({ ...draft, firstPublishedAt: past }, policy),
    null,
  );
});

test("no share nudge when share evidence is unknown or the host has a booking", () => {
  assert.equal(selectMeetHostNudge(published, policy), "share-link");
  assert.equal(
    selectMeetHostNudge({ ...published, shareEvidence: "unknown" }, policy),
    null,
  );
  assert.equal(
    selectMeetHostNudge({ ...published, shareEvidence: "shared" }, policy),
    null,
  );
  assert.equal(
    selectMeetHostNudge({ ...published, hasBooking: true }, policy),
    null,
  );
  assert.equal(
    selectMeetHostNudge({ ...published, pageState: "paused" }, policy),
    null,
  );
});

const options = {
  hostId: "test-host",
  settingsUrl: "https://example.test/meetings",
  unsubscribeUrl: "https://example.test/unsubscribe",
};

test("overlapping runs send at most one message and the body is copyable", async () => {
  const seen = new Set<string>();
  let count = 0;
  const run = () =>
    deliverMeetHostNudge(policy, options, {
      readHost: async () => published,
      claim: async (key) => {
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      },
      send: async (message) => {
        count++;
        assert.match(
          message.text,
          /Pick a time that works for you: https:\/\/example.test\/book\/host/,
        );
        assert.match(message.headers["List-Unsubscribe"], /unsubscribe/);
      },
    });
  assert.deepEqual(await Promise.all([run(), run()]), [true, false]);
  assert.equal(count, 1);
});

test("changes after claim stop a send", async () => {
  let reads = 0;
  assert.equal(
    await deliverMeetHostNudge(policy, options, {
      readHost: async () => (reads++ ? { ...draft, suppressed: true } : draft),
      claim: async () => true,
      send: async () => assert.fail("must not send after unsubscribe"),
    }),
    false,
  );
});
