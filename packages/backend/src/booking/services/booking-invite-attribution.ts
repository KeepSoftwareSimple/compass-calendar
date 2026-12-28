import { BOOKING_ATTRIBUTION_CAMPAIGN } from "@core/booking/booking-attribution";
import { type Schema_UserBilling } from "@core/types/user.types";
import { deriveBillingStatus } from "@backend/billing/services/billing.service";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import mongoService from "@backend/common/services/mongo.service";

/** Tagged so guests who find Compass Meetings through a host's invite show up as their own channel. */
export const BOOKING_ATTRIBUTION_URL = `https://www.compasscalendar.com/meet?utm_source=compass_meet&utm_medium=invite&utm_campaign=${BOOKING_ATTRIBUTION_CAMPAIGN}`;

export async function canRemoveBookingInviteAttribution(
  userId: BookingPageRecord["userId"],
): Promise<boolean> {
  const user = await mongoService.user.findOne(
    { _id: userId },
    { projection: { billing: 1 } },
  );
  return billingAllowsRemovingInviteAttribution(user?.billing);
}

export function billingAllowsRemovingInviteAttribution(
  billing: Schema_UserBilling | undefined,
): boolean {
  const { subscriptionStatus, isReadOnly } = deriveBillingStatus(billing);
  return (
    !isReadOnly &&
    (subscriptionStatus === "active" || subscriptionStatus === "past_due")
  );
}

/** Reassess access at delivery. A downgrade never erases the host's choice. */
export async function resolveBookingInviteAttribution(
  page: Pick<BookingPageRecord, "userId" | "hideInviteAttribution">,
): Promise<boolean> {
  return (
    !page.hideInviteAttribution ||
    !(await canRemoveBookingInviteAttribution(page.userId))
  );
}
