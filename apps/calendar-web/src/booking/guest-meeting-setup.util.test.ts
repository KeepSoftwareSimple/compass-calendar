import {
  type AdminPutBookingPageInput,
  buildDefaultAdminPutInput,
} from "@core/types/booking.contracts";
import {
  CalendarIdSchema,
  TimeZoneSchema,
} from "@core/types/domain-primitives";
import { createMockCalendar } from "@web/__tests__/utils/factories/calendar.factory";
import {
  clearGuestMeetingSetupDraft,
  guestDraftForAuthenticatedHost,
  isGuestMeetingSetupReadyToPublish,
  readGuestMeetingSetupDraft,
  setGuestMeetingSetupReadyToPublish,
  writeGuestMeetingSetupDraft,
} from "@web/booking/guest-meeting-setup.util";
import {
  isGuestMeetingSetupCalendlyIntent,
  isGuestMeetingSetupPaidIntent,
  readGuestMeetingSetupStep,
  rememberGuestMeetingSetupIntent,
  writeGuestMeetingSetupStep,
} from "@web/booking/guest-meeting-setup-draft.util";
import { suggestGuestMeetingSetupSlug } from "@web/booking/suggest-meeting-setup-slug.util";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import { beforeEach, describe, expect, it } from "bun:test";

const draft = (
  overrides: Partial<AdminPutBookingPageInput> = {},
): AdminPutBookingPageInput => ({
  ...buildDefaultAdminPutInput(TimeZoneSchema.parse("Europe/Berlin")),
  ...overrides,
});

describe("guest meeting setup draft", () => {
  beforeEach(() => {
    clearGuestMeetingSetupDraft();
  });

  it("has no draft before the guest touches the wizard", () => {
    expect(readGuestMeetingSetupDraft()).toBeNull();
  });

  it("round-trips the wizard form", () => {
    const form = draft({ durationMinutes: 45 });

    writeGuestMeetingSetupDraft(form);

    expect(readGuestMeetingSetupDraft()).toEqual(form);
  });

  it("restores final review only alongside a valid saved draft", () => {
    setGuestMeetingSetupReadyToPublish(true);
    expect(isGuestMeetingSetupReadyToPublish()).toBe(false);

    writeGuestMeetingSetupDraft(draft());
    expect(isGuestMeetingSetupReadyToPublish()).toBe(true);

    setGuestMeetingSetupReadyToPublish(false);
    expect(isGuestMeetingSetupReadyToPublish()).toBe(false);
    expect(readGuestMeetingSetupDraft()).not.toBeNull();
  });

  it("resumes the last guest step only with a valid draft, and clears it on publish", () => {
    writeGuestMeetingSetupStep("duration");
    expect(readGuestMeetingSetupStep()).toBe("address");
    writeGuestMeetingSetupDraft(draft());
    expect(readGuestMeetingSetupStep()).toBe("duration");
    expect(isGuestMeetingSetupReadyToPublish()).toBe(false);
    writeGuestMeetingSetupStep("live");
    expect(readGuestMeetingSetupStep()).toBe("live");
    expect(isGuestMeetingSetupReadyToPublish()).toBe(true);
    writeGuestMeetingSetupStep("hours");
    expect(readGuestMeetingSetupStep()).toBe("hours");
    expect(isGuestMeetingSetupReadyToPublish()).toBe(false);
    clearGuestMeetingSetupDraft();
    writeGuestMeetingSetupDraft(draft());
    expect(readGuestMeetingSetupStep()).toBe("address");
  });

  it("associates only exact paid CTA sources with a valid guest draft", () => {
    rememberGuestMeetingSetupIntent(
      "?meetingSetup=1&from=consultants_paid_setup",
    );
    expect(isGuestMeetingSetupPaidIntent()).toBe(false);
    writeGuestMeetingSetupDraft(draft());
    expect(isGuestMeetingSetupPaidIntent()).toBe(true);
    rememberGuestMeetingSetupIntent("?meetingSetup=1&from=homepage_plan");
    expect(isGuestMeetingSetupPaidIntent()).toBe(false);
    rememberGuestMeetingSetupIntent("?meetingSetup=1&from=pricing_paid_setup");
    expect(isGuestMeetingSetupPaidIntent()).toBe(true);
    rememberGuestMeetingSetupIntent("?meetingSetup=1&from=homepage_paid_setup");
    expect(isGuestMeetingSetupPaidIntent()).toBe(true);
    rememberGuestMeetingSetupIntent(
      "?meetingSetup=1&from=consultants_paid_setup_other",
    );
    expect(isGuestMeetingSetupPaidIntent()).toBe(false);
    rememberGuestMeetingSetupIntent(
      "?meetingSetup=1&from=consultants_paid_setup",
    );
    clearGuestMeetingSetupDraft();
    writeGuestMeetingSetupDraft(draft());
    expect(isGuestMeetingSetupPaidIntent()).toBe(false);
  });

  it("preserves only the explicit Calendly migration intent", () => {
    rememberGuestMeetingSetupIntent("?meetingSetup=1&from=calendly_switch");
    expect(isGuestMeetingSetupCalendlyIntent()).toBe(true);
    expect(isGuestMeetingSetupPaidIntent()).toBe(false);
    rememberGuestMeetingSetupIntent("?meetingSetup=1&from=homepage_plan");
    expect(isGuestMeetingSetupCalendlyIntent()).toBe(false);
    rememberGuestMeetingSetupIntent("?meetingSetup=1&from=calendly_switch");
    clearGuestMeetingSetupDraft();
    expect(isGuestMeetingSetupCalendlyIntent()).toBe(false);
  });

  it("clears the draft once it has been claimed", () => {
    writeGuestMeetingSetupDraft(draft());
    setGuestMeetingSetupReadyToPublish(true);

    clearGuestMeetingSetupDraft();

    expect(readGuestMeetingSetupDraft()).toBeNull();
    expect(isGuestMeetingSetupReadyToPublish()).toBe(false);
    expect(
      persistentBrowserStore.get(
        STORAGE_KEYS.GUEST_MEETING_SETUP_READY_TO_PUBLISH,
      ),
    ).toBeNull();
  });

  it("reads as no draft when the stored value is not a booking form", () => {
    persistentBrowserStore.set(
      STORAGE_KEYS.GUEST_MEETING_SETUP_DRAFT,
      JSON.stringify({ durationMinutes: "forty five" }),
    );

    expect(readGuestMeetingSetupDraft()).toBeNull();
  });

  it("resets the destination to the first writable calendar after sign-up", () => {
    const writable = createMockCalendar({
      id: CalendarIdSchema.parse(createObjectIdString()),
    });
    const form = draft({ slug: "meet-me" });

    const hydrated = guestDraftForAuthenticatedHost(
      form,
      [writable],
      [writable],
    );

    expect(hydrated.slug).toBe("meet-me");
    expect(hydrated.destinationCalendarId).toBe(writable.id);
    expect(hydrated.blockingCalendarIds).toContain(writable.id);
  });

  it("keeps the suggested nautical address for a new account", () => {
    const writable = createMockCalendar({
      id: CalendarIdSchema.parse(createObjectIdString()),
    });
    const suggested = suggestGuestMeetingSetupSlug();

    const hydrated = guestDraftForAuthenticatedHost(
      draft({ slug: suggested }),
      [writable],
      [writable],
      null,
    );

    expect(hydrated.slug).toBe(suggested);
  });

  it("swaps a kept guest suggestion for the account's saved address", () => {
    const writable = createMockCalendar({
      id: CalendarIdSchema.parse(createObjectIdString()),
    });
    const form = draft({ slug: suggestGuestMeetingSetupSlug() });

    const hydrated = guestDraftForAuthenticatedHost(
      form,
      [writable],
      [writable],
      "anaruiz",
    );

    expect(hydrated.slug).toBe("anaruiz");
  });

  it("keeps an address the guest typed themselves", () => {
    const writable = createMockCalendar({
      id: CalendarIdSchema.parse(createObjectIdString()),
    });

    const hydrated = guestDraftForAuthenticatedHost(
      draft({ slug: "ana-coaching" }),
      [writable],
      [writable],
      "anaruiz",
    );

    expect(hydrated.slug).toBe("ana-coaching");
  });

  it("reads as no draft when the stored value is not JSON", () => {
    persistentBrowserStore.set(
      STORAGE_KEYS.GUEST_MEETING_SETUP_DRAFT,
      "{not json",
    );

    expect(readGuestMeetingSetupDraft()).toBeNull();
  });
});
