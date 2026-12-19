import Stripe from "stripe";
import { STRIPE_API_VERSION } from "@backend/billing/services/stripe.client";
import { createMeetStripeGateway } from "@backend/booking/services/meet-payment.stripe";
import { CONFIG } from "@backend/common/constants/config.constants";

let gateway: ReturnType<typeof createMeetStripeGateway> | undefined;

export function meetStripeGateway():
  | ReturnType<typeof createMeetStripeGateway>
  | undefined {
  const key = CONFIG.MEET_STRIPE_SECRET_KEY;
  if (!key || !CONFIG.MEET_STRIPE_WEBHOOK_SECRET) return undefined;
  gateway ??= createMeetStripeGateway(
    new Stripe(key, { apiVersion: STRIPE_API_VERSION }),
  );
  return gateway;
}

// Pause new charges without turning off webhook settlement and recovery.
export const acceptsNewMeetCheckouts = (): boolean =>
  CONFIG.MEET_STRIPE_NEW_CHECKOUTS &&
  Boolean(CONFIG.MEET_STRIPE_PAYMENT_CONFIGURATION && meetStripeGateway());

export const meetIsLiveMode = (): boolean =>
  /^(sk|rk)_live_/.test(CONFIG.MEET_STRIPE_SECRET_KEY ?? "");
