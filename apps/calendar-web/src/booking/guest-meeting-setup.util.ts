import {
  type AdminPutBookingPageInput,
  AdminPutBookingPageInputSchema,
} from "@core/types/booking.contracts";
import { type Calendar } from "@core/types/calendar.contracts";
import { defaultBlockingCalendarIdsForDestination } from "@web/booking/booking.util";
import { suggestGuestMeetingSetupSlug } from "@web/booking/suggest-meeting-setup-slug.util";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import {
  readJsonValue,
  writeJsonValue,
} from "@web/common/storage/json-value.store";

/**
 * The wizard draft an anonymous visitor builds before signing up. Storage
 * failures and a draft this build's schema no longer accepts both read back
 * as "no draft": the section then seeds from defaults rather than throwing
 * into the render.
 */
export function readGuestMeetingSetupDraft(): AdminPutBookingPageInput | null {
  return readJsonValue(
    STORAGE_KEYS.GUEST_MEETING_SETUP_DRAFT,
    AdminPutBookingPageInputSchema.nullable(),
    null,
  );
}

export function writeGuestMeetingSetupDraft(
  form: AdminPutBookingPageInput,
): void {
  writeJsonValue(STORAGE_KEYS.GUEST_MEETING_SETUP_DRAFT, form);
}

export function clearGuestMeetingSetupDraft(): void {
  persistentBrowserStore.remove(STORAGE_KEYS.GUEST_MEETING_SETUP_DRAFT);
}

/**
 * Guest drafts may reference placeholder calendars; pick a writable
 * destination after sign-up. A guest who kept the random "user123456"
 * suggestion gets the account's own suggestion (from their name or email)
 * instead, since that is the link they will hand to clients.
 */
export function guestDraftForAuthenticatedHost(
  draft: AdminPutBookingPageInput,
  writableCalendars: Calendar[],
  availabilityCalendars: Calendar[],
  accountSuggestedSlug?: string | null,
): AdminPutBookingPageInput {
  const destinationCalendarId =
    writableCalendars[0]?.id ?? draft.destinationCalendarId;
  const keptGuestSuggestion = draft.slug === suggestGuestMeetingSetupSlug();
  return {
    ...draft,
    slug:
      keptGuestSuggestion && accountSuggestedSlug
        ? accountSuggestedSlug
        : draft.slug,
    destinationCalendarId,
    blockingCalendarIds: defaultBlockingCalendarIdsForDestination(
      destinationCalendarId,
      availabilityCalendars,
    ),
  };
}
