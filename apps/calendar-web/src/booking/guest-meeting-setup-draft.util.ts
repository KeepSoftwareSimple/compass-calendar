import {
  type AdminPutBookingPageInput,
  AdminPutBookingPageInputSchema,
} from "@core/types/booking.contracts";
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

/** Restore final review only when the browser still has a valid draft. */
export function isGuestMeetingSetupReadyToPublish(): boolean {
  return (
    persistentBrowserStore.get(
      STORAGE_KEYS.GUEST_MEETING_SETUP_READY_TO_PUBLISH,
    ) === "1" && readGuestMeetingSetupDraft() != null
  );
}

export function setGuestMeetingSetupReadyToPublish(ready: boolean): void {
  if (ready) {
    persistentBrowserStore.set(
      STORAGE_KEYS.GUEST_MEETING_SETUP_READY_TO_PUBLISH,
      "1",
    );
  } else {
    persistentBrowserStore.remove(
      STORAGE_KEYS.GUEST_MEETING_SETUP_READY_TO_PUBLISH,
    );
  }
}

export function clearGuestMeetingSetupDraft(): void {
  setGuestMeetingSetupReadyToPublish(false);
  persistentBrowserStore.remove(STORAGE_KEYS.GUEST_MEETING_SETUP_DRAFT);
}
