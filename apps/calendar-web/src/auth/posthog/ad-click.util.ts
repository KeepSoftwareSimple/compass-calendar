import { type CaptureResult } from "posthog-js";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

/** Click ids ad platforms append to landing URLs. */
const AD_CLICK_PARAMS = [
  "gclid",
  "gbraid",
  "wbraid",
  "fbclid",
  "oppref",
] as const;
type AdClickParam = (typeof AD_CLICK_PARAMS)[number];

type StoredAdClick = {
  param: AdClickParam;
  id: string;
  at: number;
  campaign?: "consultants_meetings";
  consentedAt?: number;
};
type AdClickProperties = Record<string, string | number>;

export const AD_CLICK_PROPERTY_KEYS = [
  "ad_gclid",
  "ad_gbraid",
  "ad_wbraid",
  "ad_fbc",
  "ad_oppref",
  "ad_click_kind",
  "ad_click_at",
  "ad_click_campaign",
  "ad_measurement_consent_at",
] as const;

/** Maximum retention, not a promise that every network accepts 90-day clicks. */
const AD_CLICK_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const CHATGPT_CLICK_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function validClickId(param: AdClickParam, id: unknown): id is string {
  if (typeof id !== "string" || id.trim().length === 0) return false;
  // OpenAI click references are opaque. Reject whitespace instead of
  // rewriting the original value, and retain a bounded URL-sized value.
  if (param === "oppref") return id === id.trim() && id.length <= 2048;
  return id.length <= 512;
}

function readStored(now: number): StoredAdClick | null {
  const raw = persistentBrowserStore.get(STORAGE_KEYS.AD_CLICK);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAdClick>;
    if (
      AD_CLICK_PARAMS.includes(parsed.param as AdClickParam) &&
      validClickId(parsed.param as AdClickParam, parsed.id) &&
      typeof parsed.at === "number" &&
      Number.isFinite(parsed.at) &&
      parsed.at <= now &&
      (parsed.param !== "oppref" ||
        (parsed.campaign === "consultants_meetings" &&
          typeof parsed.consentedAt === "number" &&
          Number.isFinite(parsed.consentedAt) &&
          parsed.consentedAt >= parsed.at &&
          parsed.consentedAt <= now)) &&
      now - parsed.at <=
        (parsed.param === "oppref" ? CHATGPT_CLICK_TTL_MS : AD_CLICK_TTL_MS)
    ) {
      return parsed as StoredAdClick;
    }
  } catch {
    // Invalid persisted attribution is never reused.
  }
  persistentBrowserStore.remove(STORAGE_KEYS.AD_CLICK);
  return null;
}

function readClickParam(search: string): Omit<StoredAdClick, "at"> | null {
  const params = new URLSearchParams(search);
  for (const param of AD_CLICK_PARAMS) {
    if (param === "oppref" && params.getAll(param).length !== 1) continue;
    const raw = params.get(param);
    const id = param === "oppref" ? raw : raw?.trim();
    if (validClickId(param, id)) {
      const campaign =
        param === "oppref" &&
        params.getAll("utm_source").length === 1 &&
        params.get("utm_source") === "chatgpt" &&
        params.getAll("utm_medium").length === 1 &&
        params.get("utm_medium") === "paid" &&
        params.getAll("utm_campaign").length === 1 &&
        params.get("utm_campaign") === "consultants_meetings"
          ? "consultants_meetings"
          : undefined;
      return { param, id, ...(campaign ? { campaign } : {}) };
    }
  }
  return null;
}

function clickProperties(stored: StoredAdClick): AdClickProperties {
  return {
    ...(stored.param === "fbclid"
      ? { ad_fbc: `fb.1.${stored.at}.${stored.id}` }
      : { [`ad_${stored.param}`]: stored.id }),
    ad_click_kind: stored.param,
    ad_click_at: stored.at,
    ...(stored.param === "oppref" && stored.campaign === "consultants_meetings"
      ? {
          ad_click_campaign: stored.campaign,
          ad_measurement_consent_at: stored.consentedAt!,
        }
      : {}),
  };
}

/**
 * Remember one newest click for later conversions. Re-reading a URL or
 * forwarding the same click through a CTA must not refresh its original age.
 */
export function captureAdClickProperties(
  search: string,
  now: number = Date.now(),
): AdClickProperties {
  const incoming = readClickParam(search);
  let stored = readStored(now);
  if (
    incoming &&
    incoming.param !== "oppref" &&
    (!stored || stored.param !== incoming.param || stored.id !== incoming.id)
  ) {
    persistentBrowserStore.set(
      STORAGE_KEYS.AD_CLICK,
      JSON.stringify({ ...incoming, at: now } satisfies StoredAdClick),
    );
    stored = readStored(now);
  }
  return stored ? clickProperties(stored) : {};
}

/** True when this page load itself carries a valid ad click. */
export function hasAdClickParam(search: string): boolean {
  const incoming = readClickParam(search);
  return incoming !== null && incoming.param !== "oppref";
}

/** A valid, unambiguous click on the selected campaign, not a consent grant. */
export function isChatgptMeasurementOffer(search: string): boolean {
  const candidate = readClickParam(search);
  return (
    candidate?.param === "oppref" &&
    candidate.campaign === "consultants_meetings"
  );
}

/** Only invoked from the consultant landing page's explicit optional choice. */
export function grantChatgptMeasurement(
  search: string,
  visitedAt: number,
  now: number = Date.now(),
): boolean {
  const candidate = readClickParam(search);
  if (
    candidate?.param !== "oppref" ||
    candidate.campaign !== "consultants_meetings" ||
    !Number.isFinite(visitedAt) ||
    visitedAt > now ||
    now - visitedAt > CHATGPT_CLICK_TTL_MS
  )
    return false;
  const previous = readStored(now);
  if (previous?.param === "oppref" && previous.id === candidate.id) return true;
  return persistentBrowserStore.set(
    STORAGE_KEYS.AD_CLICK,
    JSON.stringify({
      ...candidate,
      at: visitedAt,
      consentedAt: now,
    } satisfies StoredAdClick),
  );
}

export function hasChatgptMeasurementConsent(now = Date.now()): boolean {
  return readStored(now)?.param === "oppref";
}

/** Withdrawal removes the browser's reference; send filtering drops stale SDK values. */
export function withdrawChatgptMeasurement(now = Date.now()): void {
  if (readStored(now)?.param === "oppref") {
    persistentBrowserStore.remove(STORAGE_KEYS.AD_CLICK);
  }
}

/** Never put an opaque ad reference in ordinary SDK page URLs or CTA hrefs. */
export function stripChatgptReferenceFromAddress(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has("oppref")) return;
  url.searchParams.delete("oppref");
  window.history.replaceState(
    window.history.state,
    "",
    url.pathname + url.search + url.hash,
  );
}

/** Explicit logout/deletion only, not an expired or refreshed auth session. */
export function clearAdClickState(): void {
  persistentBrowserStore.remove(STORAGE_KEYS.AD_CLICK);
  persistentBrowserStore.remove(STORAGE_KEYS.AD_CLICK_OWNER);
}

/**
 * Remember the identified account locally. If auth changes to a different
 * account without an explicit logout, drop its predecessor's click before
 * identifying the new user. The SDK's user id covers pre-upgrade sessions.
 */
export function recordAdClickOwner(
  userId: string,
  sdkUserId: unknown,
): boolean {
  const previous = persistentBrowserStore.get(STORAGE_KEYS.AD_CLICK_OWNER);
  const sdkOwner =
    typeof sdkUserId === "string" && sdkUserId.length > 0 ? sdkUserId : null;
  const changed = [previous, sdkOwner].some(
    (owner) => owner !== null && owner !== userId,
  );
  if (changed) clearAdClickState();
  persistentBrowserStore.set(STORAGE_KEYS.AD_CLICK_OWNER, userId);
  return changed;
}

/**
 * SDK superproperties persist independently of our click storage. Remove
 * stale values even in a long-open tab or after another tab clears storage.
 */
export function filterAdClickTelemetry(
  event: CaptureResult | null,
  now: number = Date.now(),
): CaptureResult | null {
  if (
    !event ||
    !AD_CLICK_PROPERTY_KEYS.some((key) => key in event.properties)
  ) {
    return event;
  }
  const stored = captureAdClickProperties("", now);
  const current =
    stored.ad_click_kind === "oppref" && event.event !== "signup_completed"
      ? {}
      : stored;
  const properties = { ...event.properties };
  for (const key of AD_CLICK_PROPERTY_KEYS) {
    if (properties[key] !== current[key]) delete properties[key];
  }
  return { ...event, properties };
}
