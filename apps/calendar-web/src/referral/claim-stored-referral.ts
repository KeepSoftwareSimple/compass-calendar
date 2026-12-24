import { ReferralApi } from "@web/api/referral.api";
import { isApiError } from "@web/api/util/api.util";
import {
  clearStoredReferralCode,
  readStoredReferralCode,
} from "@web/referral/referral-capture.util";

let inFlight: Promise<void> | null = null;

/**
 * Hands a friend's code from this browser to the signed-in account. The
 * server decides whether it counts (only brand new accounts do), so an old
 * account that clicks a link is simply not attributed. The code is forgotten
 * once the server answers; a network failure keeps it for the next load.
 */
export function claimStoredReferral(): Promise<void> {
  const code = readStoredReferralCode();
  if (!code) return Promise.resolve();
  inFlight ??= ReferralApi.claim(code)
    .then(() => clearStoredReferralCode())
    .catch((error: unknown) => {
      if (isApiError(error) && error.response) clearStoredReferralCode();
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
