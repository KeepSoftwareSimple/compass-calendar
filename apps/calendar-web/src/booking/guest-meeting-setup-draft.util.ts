import {
  type AdminPutBookingPageInput,
  AdminPutBookingPageInputSchema,
} from "@core/types/booking.contracts";
import { type SetupStepId } from "@web/booking/setup/setup-steps";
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

/** Keep intermediate steps on refresh; legacy final-review drafts still resume. */
export function readGuestMeetingSetupStep(): SetupStepId {
  if (readGuestMeetingSetupDraft() == null) return "address";
  if (isGuestMeetingSetupReadyToPublish()) return "live";
  const step = persistentBrowserStore.get(
    STORAGE_KEYS.GUEST_MEETING_SETUP_STEP,
  );
  return step === "hours" || step === "duration" || step === "destination"
    ? step
    : "address";
}

export function writeGuestMeetingSetupStep(step: SetupStepId): void {
  persistentBrowserStore.set(STORAGE_KEYS.GUEST_MEETING_SETUP_STEP, step);
  setGuestMeetingSetupReadyToPublish(step === "live");
}

/** Only our explicit paid-setup CTAs opt a guest draft into contextual copy. */
export function rememberGuestMeetingSetupIntent(search: string): void {
  const source = new URLSearchParams(search).get("from");
  setGuestMeetingSetupCalendlyIntent(source === "calendly_switch");
  setGuestMeetingSetupPaidIntent(
    source === "consultants_paid_setup" ||
      source === "pricing_paid_setup" ||
      source === "homepage_paid_setup",
  );
}

export function setGuestMeetingSetupPaidIntent(paid: boolean): void {
  if (paid) {
    persistentBrowserStore.set(
      STORAGE_KEYS.GUEST_MEETING_SETUP_PAID_INTENT,
      "1",
    );
  } else {
    persistentBrowserStore.remove(STORAGE_KEYS.GUEST_MEETING_SETUP_PAID_INTENT);
  }
}

export function isGuestMeetingSetupPaidIntent(): boolean {
  return (
    persistentBrowserStore.get(STORAGE_KEYS.GUEST_MEETING_SETUP_PAID_INTENT) ===
      "1" && readGuestMeetingSetupDraft() != null
  );
}

export function setGuestMeetingSetupCalendlyIntent(active: boolean): void {
  if (active) {
    persistentBrowserStore.set(
      STORAGE_KEYS.GUEST_MEETING_SETUP_CALENDLY_INTENT,
      "1",
    );
  } else {
    persistentBrowserStore.remove(
      STORAGE_KEYS.GUEST_MEETING_SETUP_CALENDLY_INTENT,
    );
  }
}

export function isGuestMeetingSetupCalendlyIntent(): boolean {
  return (
    persistentBrowserStore.get(
      STORAGE_KEYS.GUEST_MEETING_SETUP_CALENDLY_INTENT,
    ) === "1"
  );
}

export function clearGuestMeetingSetupDraft(): void {
  setGuestMeetingSetupCalendlyIntent(false);
  setGuestMeetingSetupReadyToPublish(false);
  persistentBrowserStore.remove(STORAGE_KEYS.GUEST_MEETING_SETUP_STEP);
  setGuestMeetingSetupPaidIntent(false);
  persistentBrowserStore.remove(STORAGE_KEYS.GUEST_MEETING_SETUP_DRAFT);
}
