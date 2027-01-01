import { type CaptureResult } from "posthog-js";
import {
  captureAdClickProperties,
  clearAdClickState,
  filterAdClickTelemetry,
  grantChatgptMeasurement,
  hasAdClickParam,
  recordAdClickOwner,
  withdrawChatgptMeasurement,
} from "@web/auth/posthog/ad-click.util";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { afterEach, describe, expect, it } from "bun:test";

const TAGS =
  "&utm_source=chatgpt&utm_medium=paid&utm_campaign=consultants_meetings";
const grant = (id: string, at: number) => {
  expect(grantChatgptMeasurement(`?oppref=${id}${TAGS}`, at, at)).toBe(true);
  return captureAdClickProperties("", at);
};

const DAY_MS = 24 * 60 * 60 * 1000;

afterEach(clearAdClickState);

describe("captureAdClickProperties", () => {
  it("returns nothing for a visit that didn't come from an ad", () => {
    expect(captureAdClickProperties("?utm_source=newsletter")).toEqual({});
  });

  it("keeps the Google click and original age across later visits and CTA hops", () => {
    const expected = {
      ad_gclid: "abc",
      ad_click_kind: "gclid",
      ad_click_at: 1_000,
    };
    expect(captureAdClickProperties("?gclid=abc", 1_000)).toEqual(expected);
    expect(captureAdClickProperties("", 2_000)).toEqual(expected);
    expect(captureAdClickProperties("?gclid=abc", 3_000)).toEqual(expected);
  });

  it("replaces the old click with the latest network and formats Meta correctly", () => {
    captureAdClickProperties("?gclid=abc", 1_000);
    expect(captureAdClickProperties("?fbclid=xyz", 1_700_000_000_000)).toEqual({
      ad_fbc: "fb.1.1700000000000.xyz",
      ad_click_kind: "fbclid",
      ad_click_at: 1_700_000_000_000,
    });
  });

  it("preserves the opaque ChatGPT click across signup and CTA hops", () => {
    captureAdClickProperties("?gclid=old", 0);
    const click = grant("ref%2B%2F%3D", 1_000);
    expect(click).toEqual({
      ad_oppref: "ref+/=",
      ad_click_kind: "oppref",
      ad_click_at: 1_000,
      ad_click_campaign: "consultants_meetings",
      ad_measurement_consent_at: 1_000,
    });
    expect(recordAdClickOwner("first-user", undefined)).toBe(false);
    expect(captureAdClickProperties("?oppref=ref%2B%2F%3D", 3_000)).toEqual(
      click,
    );
    expect(captureAdClickProperties("", 4_000)).toEqual(click);
    expect(recordAdClickOwner("second-user", "first-user")).toBe(true);
    expect(captureAdClickProperties("", 5_000)).toEqual({});
  });

  it("only records a selected campaign after explicit consent", () => {
    expect(captureAdClickProperties(`?oppref=meet-ad${TAGS}`, 1_000)).toEqual(
      {},
    );
    expect(grantChatgptMeasurement("?oppref=calendar-ad", 1_000, 1_000)).toBe(
      false,
    );
    const tagged = grant("meet-ad", 2_000);
    expect(tagged.ad_click_campaign).toBe("consultants_meetings");
    expect(captureAdClickProperties("", 3_000)).toEqual(tagged);
    withdrawChatgptMeasurement(4_000);
    expect(captureAdClickProperties(`?oppref=meet-ad${TAGS}`, 5_000)).toEqual(
      {},
    );
  });

  it("rejects duplicated and blank ChatGPT references", () => {
    for (const query of [
      "?oppref=one&oppref=two",
      "?oppref=one&oppref=one",
      "?oppref=&oppref=one",
      "?oppref=%20",
    ]) {
      expect(hasAdClickParam(query)).toBe(false);
      expect(captureAdClickProperties(query, 1_000)).toEqual({});
    }
  });

  it("does not assign the campaign on ambiguous campaign tags", () => {
    const query =
      "?oppref=ref&utm_source=chatgpt&utm_source=google&utm_medium=paid&utm_campaign=consultants_meetings";
    expect(captureAdClickProperties(query, 1_000)).not.toHaveProperty(
      "ad_click_campaign",
    );
  });

  it("expires a ChatGPT click after thirty days without refreshing its age", () => {
    const click = grant("click", 1_000);
    expect(captureAdClickProperties("", 1_000 + 30 * DAY_MS)).toEqual(click);
    expect(captureAdClickProperties("", 1_001 + 30 * DAY_MS)).toEqual({});
  });

  it("deletes expired local click data", () => {
    captureAdClickProperties("?gclid=old", 0);
    expect(captureAdClickProperties("", 91 * DAY_MS)).toEqual({});
    expect(persistentBrowserStore.get(STORAGE_KEYS.AD_CLICK)).toBeNull();
  });

  it("forgets the click and owner on logout; a newly tagged visit works", () => {
    captureAdClickProperties("?gclid=old", 1_000);
    recordAdClickOwner("first-user", undefined);
    clearAdClickState();
    expect(captureAdClickProperties("", 2_000)).toEqual({});
    expect(persistentBrowserStore.get(STORAGE_KEYS.AD_CLICK_OWNER)).toBeNull();
    expect(captureAdClickProperties("?gclid=new", 3_000)).toEqual({
      ad_gclid: "new",
      ad_click_kind: "gclid",
      ad_click_at: 3_000,
    });
  });

  it("preserves acquisition on first identification and same-account refresh", () => {
    const click = captureAdClickProperties("?gclid=first", 1_000);
    expect(recordAdClickOwner("first-user", undefined)).toBe(false);
    expect(recordAdClickOwner("first-user", "first-user")).toBe(false);
    expect(captureAdClickProperties("", 2_000)).toEqual(click);
    expect(recordAdClickOwner("second-user", "first-user")).toBe(true);
    expect(captureAdClickProperties("", 2_000)).toEqual({});
    expect(persistentBrowserStore.get(STORAGE_KEYS.AD_CLICK_OWNER)).toBe(
      "second-user",
    );
  });

  it("recognizes a pre-upgrade SDK account switch before attribution can transfer", () => {
    captureAdClickProperties("?gclid=old", 1_000);
    expect(recordAdClickOwner("second-user", "first-user")).toBe(true);
    expect(captureAdClickProperties("", 2_000)).toEqual({});
  });
});

describe("hasAdClickParam", () => {
  it("is true only when the URL carries a valid click id", () => {
    expect(hasAdClickParam("?gclid=abc&utm_source=google")).toBe(true);
    expect(hasAdClickParam("?utm_source=google")).toBe(false);
    expect(hasAdClickParam("?gclid=")).toBe(false);
    expect(hasAdClickParam("?oppref=ref%2B%2F%3D")).toBe(false);
    expect(hasAdClickParam("?oppref=%20ref")).toBe(false);
    expect(hasAdClickParam(`?oppref=${"x".repeat(2049)}`)).toBe(false);
    expect(hasAdClickParam(`?gclid=${"x".repeat(513)}`)).toBe(false);
  });
});

describe("filterAdClickTelemetry", () => {
  const eventWith = (properties: CaptureResult["properties"]) =>
    ({
      uuid: "test-uuid",
      event: "signup_completed",
      properties: { keep: true, ...properties },
    }) as CaptureResult;

  it("keeps only the current click after a network replacement", () => {
    const old = captureAdClickProperties("?gclid=old", 1_000);
    const current = captureAdClickProperties("?fbclid=new", 2_000);
    expect(
      filterAdClickTelemetry(eventWith({ ...old, ...current }), 3_000)
        ?.properties,
    ).toEqual({ keep: true, ...current });
  });

  it("removes a stale ChatGPT click when a new network replaces it", () => {
    const old = grant("old", 1_000);
    const current = captureAdClickProperties("?gclid=new", 2_000);
    expect(
      filterAdClickTelemetry(eventWith({ ...old, ...current }), 3_000)
        ?.properties,
    ).toEqual({ keep: true, ...current });
  });

  it("does not attach the opt-in reference to unrelated product events", () => {
    const click = grant("old", 1_000);
    expect(
      filterAdClickTelemetry({ ...eventWith(click), event: "$pageview" }, 2_000)
        ?.properties,
    ).toEqual({ keep: true });
  });

  it("strips withdrawn consent and its click from signup telemetry", () => {
    const old = grant("old", 1_000);
    withdrawChatgptMeasurement(2_000);
    expect(filterAdClickTelemetry(eventWith(old), 3_000)?.properties).toEqual({
      keep: true,
    });
  });

  it("strips stale superproperties from a long-open tab or cleared browser", () => {
    const old = captureAdClickProperties("?gclid=old", 1_000);
    const event = eventWith(old);
    expect(
      filterAdClickTelemetry(event, 1_000 + 91 * DAY_MS)?.properties,
    ).toEqual({ keep: true });
    const fresh = captureAdClickProperties("?gclid=new", 2_000);
    clearAdClickState();
    expect(filterAdClickTelemetry(eventWith(fresh), 3_000)?.properties).toEqual(
      {
        keep: true,
      },
    );
  });
});
