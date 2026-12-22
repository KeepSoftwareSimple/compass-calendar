import { type ObjectId } from "mongodb";
import { type z } from "zod/v4";
import { type MeetHostPaymentsStatusSchema } from "@core/types/booking.contracts";
import { bookingError } from "@backend/booking/booking.error";
import { bookingPageRepository } from "@backend/booking/booking-page.repository";
import {
  acceptsNewMeetCheckouts,
  meetStripeGateway,
} from "@backend/booking/services/meet-payment.config";
import { CONFIG } from "@backend/common/constants/config.constants";

export async function meetHostPaymentsStatus(
  userId: ObjectId,
): Promise<z.infer<typeof MeetHostPaymentsStatusSchema>> {
  const gateway = meetStripeGateway();
  if (!gateway || !acceptsNewMeetCheckouts()) return "unavailable";
  const page = await bookingPageRepository.findByUserId(userId);
  if (!page) return "unavailable";
  if (!page.stripeMerchantId) return "not_connected";
  return (await gateway.hostCanCharge(page.stripeMerchantId))
    ? "ready"
    : "setup_required";
}

export async function beginMeetHostOnboarding(
  userId: ObjectId,
): Promise<{ url: string }> {
  const gateway = meetStripeGateway();
  if (!gateway || !acceptsNewMeetCheckouts()) {
    throw bookingError(
      "PAYMENT_UNAVAILABLE",
      "Compass Meetings payments are unavailable.",
    );
  }
  const page = await bookingPageRepository.findByUserId(userId);
  if (!page) {
    throw bookingError("PAGE_NOT_FOUND", "Save your meeting settings first.");
  }
  let accountId = page.stripeMerchantId;
  if (!accountId) {
    const account = await gateway.createHostAccount({
      ownerReference: userId.toHexString(),
      country: "US",
    });
    await bookingPageRepository.linkStripeMerchant(userId, account.id);
    accountId = (await bookingPageRepository.findByUserId(userId))
      ?.stripeMerchantId;
    if (!accountId) {
      throw bookingError(
        "PAYMENT_UNAVAILABLE",
        "Could not link your Stripe account.",
      );
    }
  }
  // Returning to Compass is not proof of an active account. The host
  // settings read current Stripe capabilities when they reopen.
  const settingsUrl = new URL("/?meetingSetup=1", CONFIG.FRONTEND_URL).href;
  return gateway.createHostOnboardingLink(accountId, {
    refresh: settingsUrl,
    return: settingsUrl,
  });
}
