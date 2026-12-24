import { captureSafely } from "@core/logger/posthog-capture";
import { serverPosthogEventProperties } from "@backend/common/analytics/server-posthog-capture.util";
import { getBackendPostHogClient } from "@backend/common/helpers/backend-posthog-client";

/**
 * Server-side referral events, keyed by the Compass user id like the billing
 * events, so they join the same PostHog person as the web app's events.
 *
 * - `referral_signed_up`: a new account claimed a friend's link (referee).
 * - `referral_converted`: that account paid for the first time (referee).
 * - `referral_credit_granted`: the friend who shared the link got their
 *   credit (referrer).
 *
 * The web app adds `referral_link_visited` and `referral_link_copied`.
 */
export type ReferralServerEvent =
  | "referral_signed_up"
  | "referral_converted"
  | "referral_credit_granted";

export const referralAnalytics = {
  /** Best-effort; never throws. `personProperties` go on the person ($set). */
  async capture(input: {
    event: ReferralServerEvent;
    userId: string;
    properties?: Record<string, boolean | number | string>;
    personProperties?: Record<string, boolean | number | string>;
  }): Promise<boolean> {
    const properties: Record<string, unknown> =
      await serverPosthogEventProperties(input.userId, input.properties);
    if (input.personProperties) {
      properties["$set"] = input.personProperties;
    }
    return captureSafely(getBackendPostHogClient(), {
      event: input.event,
      distinctId: input.userId,
      properties,
    });
  },
};
