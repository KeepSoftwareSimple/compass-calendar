import { type AdminPutBookingPageInput } from "@core/types/booking.contracts";
import { type Calendar } from "@core/types/calendar.contracts";
import { defaultBlockingCalendarIdsForDestination } from "@web/booking/booking.util";
import { suggestGuestMeetingSetupSlug } from "@web/booking/suggest-meeting-setup-slug.util";

export {
  clearGuestMeetingSetupDraft,
  isGuestMeetingSetupReadyToPublish,
  readGuestMeetingSetupDraft,
  setGuestMeetingSetupReadyToPublish,
  writeGuestMeetingSetupDraft,
} from "@web/booking/guest-meeting-setup-draft.util";

/**
 * Guest drafts may reference placeholder calendars; pick a writable
 * destination after sign-up. A guest who kept the fun suggested address
 * (like "wandering-ahab") keeps it, unless the account already has a saved
 * address, which wins so signing in never moves an existing link.
 */
export function guestDraftForAuthenticatedHost(
  draft: AdminPutBookingPageInput,
  writableCalendars: Calendar[],
  availabilityCalendars: Calendar[],
  savedAccountSlug?: string | null,
): AdminPutBookingPageInput {
  const destinationCalendarId =
    writableCalendars[0]?.id ?? draft.destinationCalendarId;
  const keptGuestSuggestion = draft.slug === suggestGuestMeetingSetupSlug();
  return {
    ...draft,
    slug:
      keptGuestSuggestion && savedAccountSlug ? savedAccountSlug : draft.slug,
    destinationCalendarId,
    blockingCalendarIds: defaultBlockingCalendarIdsForDestination(
      destinationCalendarId,
      availabilityCalendars,
    ),
  };
}
