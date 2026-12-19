import { type ObjectId } from "mongodb";
import { Logger } from "@core/logger/winston.logger";
import { DateTimeSchema } from "@core/types/domain-primitives";
import { SyncEventCalendarIdSchema } from "@core/types/sync/event.contracts";
import { toVirtualMeetingHref } from "@core/util/conference/to-virtual-meeting-href";
import { type BookingReservationRecord } from "@backend/booking/booking-reservation.record";
import { toSyncPrincipal } from "@backend/common/services/sync-service/sync-principal";
import { getSyncServiceClient } from "@backend/common/services/sync-service/sync-service.factory";
import { unwrapSyncResult } from "@backend/common/services/sync-service/unwrap-sync-result";

const logger = Logger("app:booking.owner-upcoming");

const pickMeetLink = (
  conference: { url: string; label: string | null } | null,
): string | null => {
  const url = conference?.url?.trim();
  return url ? (toVirtualMeetingHref(url) ?? null) : null;
};

export async function resolveMeetLinksByEventId(
  userId: ObjectId,
  destinationCalendarId: string,
  reservations: readonly BookingReservationRecord[],
): Promise<Map<string, string | null>> {
  // A booking with its own Zoom meeting already knows its link.
  const zoomLinks = new Map<string, string | null>();
  for (const reservation of reservations) {
    if (reservation.calendarEventId && reservation.zoomJoinUrl) {
      zoomLinks.set(reservation.calendarEventId, reservation.zoomJoinUrl);
    }
  }
  const linked = reservations.filter(
    (
      reservation,
    ): reservation is BookingReservationRecord & {
      calendarEventId: string;
    } =>
      typeof reservation.calendarEventId === "string" &&
      !reservation.zoomJoinUrl,
  );
  if (linked.length === 0) {
    return zoomLinks;
  }

  const rangeStart = linked.reduce(
    (earliest, reservation) =>
      reservation.slotStart < earliest ? reservation.slotStart : earliest,
    linked[0]!.slotStart,
  );
  const rangeEnd = linked.reduce(
    (latest, reservation) =>
      reservation.slotEnd > latest ? reservation.slotEnd : latest,
    linked[0]!.slotEnd,
  );

  const client = getSyncServiceClient();
  const principal = toSyncPrincipal(userId.toString());
  const calendarId = SyncEventCalendarIdSchema.parse(destinationCalendarId);
  const meetLinks = new Map<string, string | null>();

  let cursor: string | undefined;
  do {
    const result = await client.listFullEvents(principal, {
      calendarIds: [calendarId],
      start: DateTimeSchema.parse(rangeStart.toISOString()),
      end: DateTimeSchema.parse(rangeEnd.toISOString()),
      cursor,
      limit: 500,
    });
    const page = unwrapSyncResult(result, {
      logger,
      logMessage: "Failed to load booking event conferences",
      userMessage: "Could not load meeting links. Try again shortly.",
    });
    for (const instance of page.instances) {
      meetLinks.set(
        instance.eventId,
        pickMeetLink(instance.content.conference),
      );
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor);

  for (const [eventId, url] of zoomLinks) {
    meetLinks.set(eventId, url);
  }
  return meetLinks;
}
