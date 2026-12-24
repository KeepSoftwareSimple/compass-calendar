import {
  REFERRAL_QUERY_PARAM,
  ReferralCodeSchema,
} from "@core/types/referral.types";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

type StoredReferral = { code: string; at: number };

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
    const code = ReferralCodeSchema.safeParse(parsed.code);
    if (
      !code.success ||
      typeof parsed.at !== "number" ||
      now - parsed.at > REFERRAL_TTL_MS
    ) {
      return null;
    }
    return code.data;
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
  const fromUrl = ReferralCodeSchema.safeParse(
    new URLSearchParams(search).get(REFERRAL_QUERY_PARAM),
  );
  if (fromUrl.success) {
    persistentBrowserStore.set(
      STORAGE_KEYS.REFERRAL,
      JSON.stringify({ code: fromUrl.data, at: now } satisfies StoredReferral),
    );
    return { code: fromUrl.data, fromLink: true };
  }
  const stored = readStoredReferralCode(now);
  return stored ? { code: stored, fromLink: false } : null;
}
