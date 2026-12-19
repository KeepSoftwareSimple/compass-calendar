import { type ObjectId } from "mongodb";
import { type BookingConference } from "@core/types/booking.contracts";
import { conferenceForDestination } from "@core/types/calendar.contracts";
import calendarService from "@backend/calendar/services/calendar.service";
import { toSyncPrincipal } from "@backend/common/services/sync-service/sync-principal";
import { getSyncServiceClient } from "@backend/common/services/sync-service/sync-service.factory";
import { zoomService } from "@backend/zoom/zoom.service";

/**
 * Conference kind for a booking page: none when the host set a location
 * (in person or by phone), Zoom when the host connected Zoom, otherwise what
 * the destination can mint (local, Meet, or Teams).
 */
export async function resolveBookingDestinationConference({
  userId,
  destinationCalendarId,
  meetingLocation,
}: {
  userId: ObjectId;
  destinationCalendarId: string;
  meetingLocation?: string | null;
}): Promise<BookingConference> {
  if (meetingLocation) {
    return "none";
  }
  if (await zoomService.usesZoom(userId)) {
    return "zoom";
  }
  const local = await calendarService.getLocalCalendar(userId);
  if (local && local._id.toHexString() === destinationCalendarId) {
    return "none";
  }

  const client = getSyncServiceClient();
  const principal = toSyncPrincipal(userId.toString());
  const calendarsResult = await client.listCalendars(principal);
  if (!calendarsResult.ok) {
    return "meet";
  }
  const destination = calendarsResult.value.calendars.find(
    (calendar) => (calendar.id as string) === destinationCalendarId,
  );
  if (!destination) {
    return "none";
  }

  const connectionsResult = await client.listConnections(principal);
  const connection = connectionsResult.ok
    ? connectionsResult.value.connections.find(
        (candidate) => candidate.id === destination.connectionId,
      )
    : undefined;
  return conferenceForDestination(
    connection?.provider ?? "google",
    destination.createsGoogleMeet !== false,
    connection?.capabilities,
  );
}
