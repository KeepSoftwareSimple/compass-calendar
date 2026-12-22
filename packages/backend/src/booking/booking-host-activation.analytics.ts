import { captureSafely } from "@core/logger/posthog-capture";
import { type BookingOperationRecord } from "@backend/booking/booking-operation.record";
import { serverPosthogEventProperties } from "@backend/common/analytics/server-posthog-capture.util";
import { getBackendPostHogClient } from "@backend/common/helpers/backend-posthog-client";

/** Separate product signal; booking-operation health telemetry stays anonymous. */
export async function captureBookingHostActivation(
  previous: Pick<BookingOperationRecord, "status">,
  current: Pick<BookingOperationRecord, "kind" | "status" | "userId">,
  propertiesForHost = serverPosthogEventProperties,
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
      properties: await propertiesForHost(hostId),
    });
  } catch {
    // Product analytics must not affect reservation confirmation or recovery.
  }
}
