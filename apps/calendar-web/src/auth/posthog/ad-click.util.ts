import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

/** Click ids ad platforms append to landing URLs. */
const AD_CLICK_PARAMS = ["gclid", "gbraid", "wbraid", "fbclid"] as const;
type AdClickParam = (typeof AD_CLICK_PARAMS)[number];

type StoredAdClick = { param: AdClickParam; id: string; at: number };

/** Google and Meta attribute conversions up to 90 days after a click. */
const AD_CLICK_TTL_MS = 90 * 24 * 60 * 60 * 1000;

function readStored(now: number): StoredAdClick | null {
  const raw = persistentBrowserStore.get(STORAGE_KEYS.AD_CLICK);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAdClick>;
    if (
      typeof parsed.id !== "string" ||
      typeof parsed.at !== "number" ||
      !AD_CLICK_PARAMS.includes(parsed.param as AdClickParam) ||
      now - parsed.at > AD_CLICK_TTL_MS
    ) {
      return null;
    }
    return parsed as StoredAdClick;
  } catch {
    return null;
  }
}

/**
 * Remembers the newest ad click id on this browser and returns it as event
 * properties, so a sign-up or a Meet page turned on days later can be sent
 * back to Google Ads or Meta as a conversion. `fbc` is Meta's click format.
 */
export function captureAdClickProperties(
  search: string,
  now: number = Date.now(),
): Record<string, string> {
  const params = new URLSearchParams(search);
  for (const param of AD_CLICK_PARAMS) {
    const id = params.get(param)?.trim();
    if (id && id.length <= 512) {
      persistentBrowserStore.set(
        STORAGE_KEYS.AD_CLICK,
        JSON.stringify({ param, id, at: now } satisfies StoredAdClick),
      );
      break;
    }
  }
  const stored = readStored(now);
  if (!stored) return {};
  if (stored.param === "fbclid") {
    return { ad_fbc: `fb.1.${stored.at}.${stored.id}` };
  }
  return { [`ad_${stored.param}`]: stored.id };
}

/** True when this page load itself came from an ad click. */
export function hasAdClickParam(search: string): boolean {
  const params = new URLSearchParams(search);
  return AD_CLICK_PARAMS.some((param) => Boolean(params.get(param)?.trim()));
}
