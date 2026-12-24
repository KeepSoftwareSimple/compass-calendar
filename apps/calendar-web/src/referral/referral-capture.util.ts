import { z } from "zod/v4";
import {
  parseReferralCode,
  REFERRAL_QUERY_PARAM,
} from "@core/util/referral-code.util";
import { BaseApi } from "@web/api/base/base.api";
import { isApiError } from "@web/api/util/api.util";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

type StoredReferral = { code: string; at: number };

let claimInFlight: Promise<void> | null = null;

/** A friend's link counts if they sign up within two months of clicking it. */
const REFERRAL_TTL_MS = 60 * 24 * 60 * 60 * 1000;

/** The friend's code this browser holds, if it is still fresh. */
export function readStoredReferralCode(
  now: number = Date.now(),
): string | null {
  const raw = persistentBrowserStore.get(STORAGE_KEYS.REFERRAL);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredReferral>;
    const code = parseReferralCode(
      typeof parsed.code === "string" ? parsed.code : null,
    );
    if (
      code === null ||
      typeof parsed.at !== "number" ||
      now - parsed.at > REFERRAL_TTL_MS
    ) {
      return null;
    }
    return code;
  } catch {
    return null;
  }
}

export function clearStoredReferralCode(): void {
  persistentBrowserStore.remove(STORAGE_KEYS.REFERRAL);
}

/**
 * Remembers the code from a `?ref=` link on this browser, so the account the
 * visitor makes later (maybe days later, maybe on the Meet page) is credited
 * to the friend who shared it. `fromLink` is true only on the visit that
 * carried the code.
 */
export function captureReferralFromUrl(
  search: string,
  now: number = Date.now(),
): { code: string; fromLink: boolean } | null {
  const fromUrl = parseReferralCode(
    new URLSearchParams(search).get(REFERRAL_QUERY_PARAM),
  );
  if (fromUrl) {
    persistentBrowserStore.set(
      STORAGE_KEYS.REFERRAL,
      JSON.stringify({ code: fromUrl, at: now } satisfies StoredReferral),
    );
    return { code: fromUrl, fromLink: true };
  }
  const stored = readStoredReferralCode(now);
  return stored ? { code: stored, fromLink: false } : null;
}

/**
 * Hands a friend's code from this browser to the signed-in account. The
 * server decides whether it counts (only brand new accounts do), so an old
 * account that clicks a link is simply not attributed. The code is forgotten
 * once the server answers; a network failure keeps it for the next load.
 */
export function claimStoredReferral(): Promise<void> {
  const code = readStoredReferralCode();
  if (!code) return Promise.resolve();
  claimInFlight ??= BaseApi.post(`/billing/referral/claim`, { code })
    .then((response) => z.object({ claimed: z.boolean() }).parse(response.data))
    .then(() => clearStoredReferralCode())
    .catch((error: unknown) => {
      if (isApiError(error) && error.response) clearStoredReferralCode();
    })
    .finally(() => {
      claimInFlight = null;
    });
  return claimInFlight;
}
