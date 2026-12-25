import { syntheticAccountPosthogFlags } from "@core/analytics/synthetic-account.util";
import { captureSafely } from "@core/logger/posthog-capture";
import { type Schema_User } from "@core/types/user.types";
import { normalizeEmailOrNull } from "@core/util/email.util";
import { type BookingOperationRecord } from "@backend/booking/booking-operation.record";
import { CONFIG } from "@backend/common/constants/config.constants";
import { getBackendPostHogClient } from "@backend/common/helpers/backend-posthog-client";
import mongoService from "@backend/common/services/mongo.service";
import { isPosthogSyntheticAccount } from "@backend/user/posthog-synthetic-account.util";

type BookingAnalyticsHost = Pick<
  Schema_User,
  "email" | "identities" | "isSynthetic"
>;

/** An exact match to a known host address is a self-booking. Missing
 * address evidence stays unknown, and aliases we do not know cannot be inferred.
 * No address or guest metadata is sent to analytics.
 */
export function hostEmailBookingFlag(
  host: BookingAnalyticsHost | null,
  guestEmail: string | undefined,
): boolean | undefined {
  const guest = normalizeEmailOrNull(guestEmail);
  const knownHostEmails = [
    host?.email,
    ...(host?.identities ?? []).map(({ email }) => email),
  ]
    .map(normalizeEmailOrNull)
    .filter((email) => email !== null);
  if (!guest || knownHostEmails.length === 0) return undefined;
  return knownHostEmails.includes(guest);
}

export function hostBookingEventProperties(
  host: BookingAnalyticsHost | null,
  guestEmail: string | undefined,
): Record<string, boolean | number | string> {
  const selfBooking = hostEmailBookingFlag(host, guestEmail);
  return {
    environment: CONFIG.NODE_ENV,
    ...(host && isPosthogSyntheticAccount(host.email, host.isSynthetic)
      ? syntheticAccountPosthogFlags()
      : {}),
    ...(selfBooking === undefined
      ? {}
      : { is_host_email_booking: selfBooking }),
  };
}

async function bookingHostEventProperties(
  hostId: string,
  guestEmail: string | undefined,
): Promise<Record<string, boolean | number | string>> {
  // Reuse the host lookup required for synthetic flags; there is no additional
  // database round trip and no change to reservation confirmation.
  const host = await mongoService.user.findOne(
    { _id: mongoService.objectId(hostId) },
    { projection: { email: 1, identities: 1, isSynthetic: 1 } },
  );
  return hostBookingEventProperties(host, guestEmail);
}

/** Separate product signal; booking-operation health telemetry stays anonymous. */
export async function captureBookingHostActivation(
  previous: Pick<BookingOperationRecord, "status">,
  current: Pick<BookingOperationRecord, "kind" | "status" | "userId"> & {
    guestEmail?: string;
  },
  propertiesForHost = bookingHostEventProperties,
): Promise<void> {
  if (
    current.kind !== "create" ||
    current.status !== "confirmed" ||
    previous.status === "confirmed"
  ) {
    return;
  }

  try {
    const client = getBackendPostHogClient();
    if (!client) return;
    const hostId = current.userId.toHexString();
    await captureSafely(client, {
      event: "booking_host_received_booking",
      distinctId: hostId,
      properties: await propertiesForHost(hostId, current.guestEmail),
    });
  } catch {
    // Product analytics must not affect reservation confirmation or recovery.
  }
}
