import {
  type MutableRefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  nextOptedOutBlockingCalendarIds,
  withDiscoveredBlockingCalendarIds,
} from "@core/booking/merge-blocking-calendars";
import {
  type AdminGetBookingPageResult,
  type AdminPutBookingPageInput,
  BOOKING_AFTER_BOOKING_URL_MAX_LENGTH,
  BOOKING_BUFFER_MINUTES,
  BOOKING_GUEST_QUESTION_MAX_LENGTH,
  BOOKING_MAX_DAILY_BOOKING_LIMIT,
  BOOKING_MAX_HORIZON_DAYS,
  BOOKING_MAX_MIN_NOTICE_HOURS,
  BOOKING_MEETING_LOCATION_MAX_LENGTH,
  BookingBufferMinutesSchema,
  isSavedBookingPage,
  localTimeToMinutes,
} from "@core/types/booking.contracts";
import { type CalendarId } from "@core/types/domain-primitives";
import { useSession } from "@web/auth/compass/session/useSession";
import { UserContext } from "@web/auth/compass/user/context/UserContext";
import { refreshUserMetadata } from "@web/auth/compass/user/util/user-metadata.util";
import { EmailConfirmationRequiredNotice } from "@web/auth/EmailConfirmationRequiredNotice";
import {
  bookingSetupSaveFailureReason,
  trackBookingSetupAddressInteraction,
  trackBookingSetupSaveFailed,
  trackBookingSetupSaveSucceeded,
  trackBookingSetupStepCompleted,
  trackBookingSetupStepViewed,
} from "@web/auth/posthog/booking-funnel";
import { trackSignupStartedAtClick } from "@web/auth/posthog/signup-funnel";
import { track } from "@web/auth/posthog/track";
import {
  selectGoogleConnectionState,
  selectSyncConnections,
  selectUserMetadataStatus,
  useUserMetadataStore,
} from "@web/auth/state/user-metadata.store";
import { useAppAccess } from "@web/billing/useAppAccess";
import { BookingBlockingCalendarsField } from "@web/booking/BookingBlockingCalendarsField";
import { BookingBrandingSettings } from "@web/booking/BookingBrandingSettings";
import { BookingCalendlyImport } from "@web/booking/BookingCalendlyImport";
import { BookingCheckboxRow } from "@web/booking/BookingCheckboxRow";
import { BookingConnectPrompt } from "@web/booking/BookingConnectPrompt";
import { BookingDestinationCalendarField } from "@web/booking/BookingDestinationCalendarField";
import { BookingFieldLabel } from "@web/booking/BookingFieldLabel";
import { BookingGuestQuestionsField } from "@web/booking/BookingGuestQuestionsField";
import { BookingMeetingLinkField } from "@web/booking/BookingMeetingLinkField";
import { BookingMeetingTypesField } from "@web/booking/BookingMeetingTypesField";
import { BookingMoreOptions } from "@web/booking/BookingMoreOptions";
import { BookingNumberField } from "@web/booking/BookingNumberField";
import { BookingSaveBar } from "@web/booking/BookingSaveBar";
import { BookingSelectField } from "@web/booking/BookingSelectField";
import { BookingShareActions } from "@web/booking/BookingShareActions";
import { BookingStatusHeader } from "@web/booking/BookingStatusHeader";
import { BookingTimeOffField } from "@web/booking/BookingTimeOffField";
import { BookingTimezoneField } from "@web/booking/BookingTimezoneField";
import { BookingWeeklyHoursEditor } from "@web/booking/BookingWeeklyHoursEditor";
import { BookingZoomField } from "@web/booking/BookingZoomField";
import {
  BOOKING_SAVE_ERROR_COPY,
  bookingSaveErrorInline,
  useBookingPageQuery,
  useBookingStatusQuery,
  useSaveBookingPageMutation,
} from "@web/booking/booking.query";
import {
  bookingSlugParseMessage,
  defaultBlockingCalendarIdsForDestination,
  getAvailabilityReadableCalendars,
  isBookingSettingsFormDirty,
  isConfiguredBookingPage,
  isLiveBookingPage,
  isPlaceholderDestinationCalendar,
  isUnconfiguredBookingPage,
  slugFromAdminBookingPage,
  validateBookingForm,
} from "@web/booking/booking.util";
import { bookingAddressPrefix } from "@web/booking/booking-address.util";
import { BOOKING_TEXT_INPUT_CLASS_NAME } from "@web/booking/booking-form.styles";
import { copyMeetingLinkThenToast } from "@web/booking/booking-link-copy";
import { setMeetingTypeDuration } from "@web/booking/booking-meeting-types.util";
import {
  type BookingField,
  bookingFieldAttrs,
  focusBookingField,
} from "@web/booking/booking-sequence.fields";
import {
  buildInitialForm,
  HORIZON_BOUNDS,
  MIN_NOTICE_BOUNDS,
  parseBookingCount,
  savedMeetingLinkUrl,
} from "@web/booking/booking-settings-form.util";
import { CalendlyCutoverPreview } from "@web/booking/CalendlyCutoverPreview";
import {
  clearGuestMeetingSetupDraft,
  guestDraftForAuthenticatedHost,
  readGuestMeetingSetupDraft,
  writeGuestMeetingSetupDraft,
} from "@web/booking/guest-meeting-setup.util";
import {
  isGuestMeetingSetupCalendlyIntent,
  readGuestMeetingSetupStep,
  setGuestMeetingSetupCalendlyIntent,
  writeGuestMeetingSetupStep,
} from "@web/booking/guest-meeting-setup-draft.util";
import { MeetPaymentSettings } from "@web/booking/MeetPaymentSettings";
import { MeetSettingsLoading } from "@web/booking/MeetSettingsLoading";
import { BookingSetupWizard } from "@web/booking/setup/BookingSetupWizard";
import {
  nextSetupStep,
  prevSetupStep,
  type SetupStepId,
  visibleSetupSteps,
} from "@web/booking/setup/setup-steps";
import { suggestGuestMeetingSetupSlug } from "@web/booking/suggest-meeting-setup-slug.util";
import { useGuestAddressAvailability } from "@web/booking/useGuestAddressAvailability";
import { useCalendarsQuery } from "@web/calendars/calendar.query";
import {
  compareCalendars,
  getWritableCalendars,
} from "@web/calendars/calendar.util";
import {
  getLocalCalendarSentinelId,
  isSentinelCalendarList,
} from "@web/calendars/local-calendar.sentinel";
import { useConnectedAccountEmails } from "@web/calendars/useDefaultTargetCalendar";
import { importOrReload } from "@web/common/utils/browser/missing-chunk-reload.util";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";
import {
  useAuthModal,
  VIEW_TO_PARAM,
} from "@web/components/AuthModal/hooks/useAuthModal";
import { useLogoutConfirmation } from "@web/components/LogoutConfirmation/hooks/useLogoutConfirmation";
import {
  selectGuestMeetingSetupActive,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { DiscardUnsavedChangesDialog } from "@web/views/Forms/EventForm/DiscardUnsavedChangesDialog";

const MORE_OPTIONS_FIELDS = new Set<BookingField>([
  "destination",
  "timezone",
  "blocking",
  "notice",
  "horizon",
  "after-booking",
  "guest-questions",
]);

interface BookingSettingsSectionProps {
  /**
   * Settings OverlayPanel owns Escape. When this returns true, Settings must
   * not dismiss: the booking form is dirty and the discard dialog is open.
   */
  dismissGuardRef?: MutableRefObject<(() => boolean) | null>;
  /** The standalone Meetings app has room to emphasize the primary link. */
  expandedShareActions?: boolean;
  /** Close Settings after the host confirms discarding unsaved booking edits. */
  onDiscardUnsaved?: () => void;
}

const BUFFER_OPTIONS = BOOKING_BUFFER_MINUTES.map((minutes) => ({
  value: String(minutes),
  label: minutes === 0 ? "None" : `${minutes} min`,
}));

const DAILY_LIMIT_OPTIONS = [
  { value: "", label: "No limit" },
  ...Array.from({ length: BOOKING_MAX_DAILY_BOOKING_LIMIT }, (_, index) => ({
    value: String(index + 1),
    label: index === 0 ? "1 meeting" : `${index + 1} meetings`,
  })),
];
export function BookingSettingsSection({
  dismissGuardRef,
  expandedShareActions = false,
  onDiscardUnsaved,
}: BookingSettingsSectionProps) {
  const { authenticated } = useSession();
  const { isOpen: isAuthModalOpen } = useAuthModal();
  const profileNotFound = useContext(UserContext)?.profileNotFound === true;
  const { openLogoutConfirmation } = useLogoutConfirmation();
  const guestMeetingSetupActive = useSettingsStore(
    selectGuestMeetingSetupActive,
  );
  const guestPreview = guestMeetingSetupActive && !authenticated;
  const [calendlyIntent, setCalendlyIntent] = useState(
    () =>
      isGuestMeetingSetupCalendlyIntent() ||
      new URLSearchParams(window.location.search).get("from") ===
        "calendly_switch",
  );
  const markCalendlyImport = () => {
    setCalendlyIntent(true);
    if (guestPreview) setGuestMeetingSetupCalendlyIntent(true);
  };
  const guestAddress = useGuestAddressAvailability();
  const googleConnectionState = useUserMetadataStore(
    selectGoogleConnectionState,
  );
  const connections = useUserMetadataStore(selectSyncConnections);
  const metadataStatus = useUserMetadataStore(selectUserMetadataStatus);
  const connectionsKnown = useUserMetadataStore(
    (state) => state.current?.connections !== undefined,
  );
  const hasHealthyConnection =
    connections.some(
      (connection) => connection.connectionState === "HEALTHY",
    ) || googleConnectionState === "HEALTHY";
  const access = useAppAccess();
  const isFreeMeet =
    guestPreview || (access.kind === "server" && access.isReadOnly);
  const effectiveTimeZone = useEffectiveTimeZone();
  const {
    data: calendars = [],
    isPending: calendarsPending,
    isSuccess: calendarsLoaded,
    refetch: refetchCalendars,
  } = useCalendarsQuery();
  const [hostCalendarsRefetchDone, setHostCalendarsRefetchDone] =
    useState(false);
  const accountEmailOrder = useConnectedAccountEmails();
  const writableCalendars = useMemo(
    () =>
      getWritableCalendars(calendars, {
        hasConnectedAccount: accountEmailOrder.length > 0,
      }).sort(compareCalendars(accountEmailOrder)),
    [accountEmailOrder, calendars],
  );
  const availabilityCalendars = useMemo(
    () =>
      getAvailabilityReadableCalendars(calendars).sort(
        compareCalendars(accountEmailOrder),
      ),
    [accountEmailOrder, calendars],
  );
  const waitingForHostCalendars =
    hasHealthyConnection &&
    writableCalendars.length === 0 &&
    calendars.length === 1 &&
    calendars[0]?.id === getLocalCalendarSentinelId() &&
    !hostCalendarsRefetchDone;

  useEffect(() => {
    if (!hasHealthyConnection || hostCalendarsRefetchDone) return;
    if (writableCalendars.length > 0) {
      setHostCalendarsRefetchDone(true);
      return;
    }
    if (
      calendars.length !== 1 ||
      calendars[0]?.id !== getLocalCalendarSentinelId()
    ) {
      setHostCalendarsRefetchDone(true);
      return;
    }
    void refetchCalendars().finally(() => {
      setHostCalendarsRefetchDone(true);
    });
  }, [
    calendars,
    hasHealthyConnection,
    hostCalendarsRefetchDone,
    refetchCalendars,
    writableCalendars.length,
  ]);

  const { data: serverPage, isPending } = useBookingPageQuery(!guestPreview);
  const isFirstRun =
    (serverPage != null && isUnconfiguredBookingPage(serverPage)) ||
    (!isPending && serverPage == null);
  const initialConnectionPending =
    authenticated &&
    !profileNotFound &&
    !guestPreview &&
    isFirstRun &&
    (!hasHealthyConnection
      ? ((!connectionsKnown || metadataStatus !== "loaded") &&
          connections.length === 0) ||
        connections.some(
          (connection) => connection.connectionState === "IMPORTING",
        ) ||
        googleConnectionState === "IMPORTING"
      : writableCalendars.length === 0 &&
        (calendarsPending ||
          calendars.every((calendar) => calendar.provider === "local")));
  const [initialSyncExpired, setInitialSyncExpired] = useState(false);
  useEffect(() => {
    if (!initialConnectionPending) {
      setInitialSyncExpired(false);
      return;
    }
    if (initialSyncExpired) return;
    // SSE normally updates account metadata and calendars during the initial
    // import. A bounded poll also covers a missed notification on sign-in.
    const poll = setInterval(() => {
      void refreshUserMetadata();
      void refetchCalendars();
    }, 5_000);
    const deadline = setTimeout(() => setInitialSyncExpired(true), 60_000);
    return () => {
      clearInterval(poll);
      clearTimeout(deadline);
    };
  }, [initialConnectionPending, initialSyncExpired, refetchCalendars]);
  const isLive = isLiveBookingPage(serverPage);
  const statusQuery = useBookingStatusQuery(isLive);
  const saveMutation = useSaveBookingPageMutation();
  const [form, setForm] = useState<AdminPutBookingPageInput>(() =>
    buildInitialForm(
      undefined,
      effectiveTimeZone,
      writableCalendars,
      availabilityCalendars,
    ),
  );
  const [saveError, setSaveError] = useState<{
    message: string;
    field?: BookingField;
    emailConfirmationRequired?: boolean;
  } | null>(null);
  const [invalidPaymentInputs, setInvalidPaymentInputs] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const reportInvalidPaymentInput = useCallback(
    (id: string, invalid: boolean) => {
      setInvalidPaymentInputs((current) => {
        if (current.has(id) === invalid) return current;
        const next = new Set(current);
        if (invalid) next.add(id);
        else next.delete(id);
        return next;
      });
    },
    [],
  );
  const [minNoticeText, setMinNoticeText] = useState(() =>
    String(form.minNoticeHours),
  );
  const [horizonText, setHorizonText] = useState(() =>
    String(form.maxHorizonDays),
  );
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [setupStep, setSetupStep] = useState<SetupStepId | null>(null);
  const setupContinueRef = useRef<HTMLButtonElement>(null);
  const focusSwitchAfterSetupRef = useRef(false);
  const guestSetupSeededRef = useRef(false);
  // The settings fieldset is disabled while a save is in flight, so focusing
  // from onError is a no-op. Wait until the mutation settles and the field
  // is enabled again.
  useLayoutEffect(() => {
    if (saveMutation.isPending || saveError?.field == null) return;
    focusBookingField(saveError.field);
  }, [saveError, saveMutation.isPending]);
  useLayoutEffect(() => {
    if (!focusSwitchAfterSetupRef.current) return;
    if (serverPage && isUnconfiguredBookingPage(serverPage)) return;
    if (focusBookingField("enabled")) {
      focusSwitchAfterSetupRef.current = false;
    }
  });
  const baselineFormRef = useRef<AdminPutBookingPageInput | null>(null);
  const optedOutBlockingRef = useRef<Set<CalendarId>>(new Set());

  const minNoticeInvalid =
    parseBookingCount(minNoticeText, MIN_NOTICE_BOUNDS) === null;
  const horizonInvalid =
    parseBookingCount(horizonText, HORIZON_BOUNDS) === null;

  // Re-seed only when the server actually answers with a different page.
  // Keying the effect on writableCalendars/effectiveTimeZone as well meant a
  // calendars refetch or a timezone-store change wiped edits mid-typing.
  const seededPageRef = useRef<AdminGetBookingPageResult | undefined>(
    undefined,
  );
  useEffect(() => {
    if (guestPreview) return;
    if (!serverPage || seededPageRef.current === serverPage) return;
    if (setupStep != null) return;
    // The week-view cache can still be the anonymous local calendar after
    // e2e (or a fresh login) flips authenticated. Seeding against that empty
    // writable list sticks a placeholder destination that the identity guard
    // will not correct.
    if (calendarsPending || waitingForHostCalendars || initialConnectionPending)
      return;
    seededPageRef.current = serverPage;
    const seeded = buildInitialForm(
      serverPage,
      effectiveTimeZone,
      writableCalendars,
      availabilityCalendars,
    );
    optedOutBlockingRef.current = new Set(
      nextOptedOutBlockingCalendarIds({
        previousOptedOut: [],
        eligible: availabilityCalendars.map((calendar) => calendar.id),
        submitted: seeded.blockingCalendarIds,
      }),
    );
    setForm(seeded);
    setMinNoticeText(String(seeded.minNoticeHours));
    setHorizonText(String(seeded.maxHorizonDays));
    baselineFormRef.current = seeded;
  }, [
    availabilityCalendars,
    calendarsPending,
    effectiveTimeZone,
    initialConnectionPending,
    guestPreview,
    serverPage,
    setupStep,
    waitingForHostCalendars,
    writableCalendars,
  ]);

  useEffect(() => {
    if (!guestPreview || guestSetupSeededRef.current) return;
    guestSetupSeededRef.current = true;
    const draft = readGuestMeetingSetupDraft();
    const guestBase = buildInitialForm(
      undefined,
      effectiveTimeZone,
      writableCalendars,
      availabilityCalendars,
    );
    const suggestedSlug = suggestGuestMeetingSetupSlug();
    const withSuggestedSlug = (
      input: AdminPutBookingPageInput,
    ): AdminPutBookingPageInput => {
      if (
        input.slug != null &&
        input.slug.length > 0 &&
        bookingSlugParseMessage(input.slug) == null
      ) {
        return input;
      }
      return { ...input, slug: suggestedSlug };
    };
    const seeded = withSuggestedSlug(draft ?? guestBase);
    setForm(seeded);
    setMinNoticeText(String(seeded.minNoticeHours));
    setHorizonText(String(seeded.maxHorizonDays));
    baselineFormRef.current = seeded;
    const persistedStep = readGuestMeetingSetupStep();
    const resumeStep = visibleSetupSteps(writableCalendars.length).includes(
      persistedStep,
    )
      ? persistedStep
      : "address";
    setSetupStep((current) => current ?? resumeStep);
  }, [
    availabilityCalendars,
    effectiveTimeZone,
    guestPreview,
    writableCalendars,
  ]);

  useEffect(() => {
    // Wait until guest seeding completes before writing; otherwise the
    // default form can briefly overwrite the persisted draft on remount.
    if (!guestPreview || setupStep == null) return;
    writeGuestMeetingSetupDraft(form);
    writeGuestMeetingSetupStep(setupStep);
  }, [form, guestPreview, setupStep]);

  // Not ready until the calendars settle and the effect above has consumed
  // this server page. The analytics effect and the render guard must read the
  // same value, or "settings opened" fires against a form the host cannot see.
  const isSeedingForm =
    !guestPreview &&
    setupStep == null &&
    (isPending ||
      calendarsPending ||
      initialConnectionPending ||
      waitingForHostCalendars ||
      (serverPage != null && seededPageRef.current !== serverPage));

  useEffect(() => {
    if (isSeedingForm) return;
    const discovered = availabilityCalendars.map((calendar) => calendar.id);
    const optedOut = [...optedOutBlockingRef.current];
    setForm((current) =>
      withDiscoveredBlockingCalendarIds(current, optedOut, discovered),
    );
    const baseline = baselineFormRef.current;
    if (baseline) {
      baselineFormRef.current = withDiscoveredBlockingCalendarIds(
        baseline,
        optedOut,
        discovered,
      );
    }
  }, [availabilityCalendars, isSeedingForm]);

  useEffect(() => {
    if (guestPreview || isSeedingForm) return;
    if (serverPage == null || !isUnconfiguredBookingPage(serverPage)) return;
    setSetupStep((current) => current ?? "address");
  }, [guestPreview, isSeedingForm, serverPage]);

  const isDirty =
    invalidPaymentInputs.size > 0 ||
    (baselineFormRef.current !== null &&
      isBookingSettingsFormDirty({
        baseline: baselineFormRef.current,
        form,
        horizonText,
        minNoticeText,
      }));

  // Installed after commit rather than written during render: Escape can only
  // reach the guard once the panel is on screen, and a render-phase ref write
  // is not safe to repeat. No dependency list on purpose, so every commit
  // reinstalls a guard closing over the current setupStep and isDirty.
  useLayoutEffect(() => {
    if (!dismissGuardRef) return;
    dismissGuardRef.current = () => {
      if (setupStep != null) {
        if (setupStep === "address") return false;
        const previous = prevSetupStep(setupStep, writableCalendars.length);
        if (previous != null) setSetupStep(previous);
        return true;
      }
      if (!isDirty) return false;
      setIsConfirmOpen(true);
      return true;
    };
    return () => {
      dismissGuardRef.current = null;
    };
  });

  const settingsOpenedRef = useRef(false);
  const configuredHostAtOpenRef = useRef(false);
  const lastSetupStepRef = useRef<SetupStepId | null>(null);
  const signupPromptInFlightRef = useRef(false);
  const guestResumeHydratedRef = useRef(false);

  useEffect(() => {
    if (settingsOpenedRef.current || initialConnectionPending) return;
    if (!hasHealthyConnection) {
      if (isPending) return;
    } else if (isSeedingForm || (isLive && !statusQuery.isFetched)) {
      return;
    }
    settingsOpenedRef.current = true;
    configuredHostAtOpenRef.current = isConfiguredBookingPage(serverPage);
    track("booking_settings_opened", {
      has_connection: hasHealthyConnection,
      is_live: hasHealthyConnection && isLive,
      is_bookable:
        hasHealthyConnection && isLive && statusQuery.data?.bookable === true,
      configured_host: configuredHostAtOpenRef.current,
    });
  }, [
    hasHealthyConnection,
    initialConnectionPending,
    isLive,
    isPending,
    isSeedingForm,
    serverPage,
    statusQuery.data?.bookable,
    statusQuery.isFetched,
  ]);

  useEffect(() => {
    if (setupStep == null) {
      lastSetupStepRef.current = null;
      return;
    }
    if (lastSetupStepRef.current === setupStep) return;
    lastSetupStepRef.current = setupStep;
    trackBookingSetupStepViewed(setupStep, {
      configured_host: configuredHostAtOpenRef.current,
    });
  }, [setupStep]);

  useEffect(() => {
    if (guestPreview && isAuthModalOpen) return;
    // The standalone wizard stays mounted under the modal. Dismissing the
    // sign-up must release its guard so the visitor can try Publish again.
    signupPromptInFlightRef.current = false;
  }, [guestPreview, isAuthModalOpen]);

  useEffect(() => {
    if (!authenticated || !guestMeetingSetupActive) return;
    const draft = readGuestMeetingSetupDraft();
    if (!draft || guestResumeHydratedRef.current) return;
    if (calendarsPending || waitingForHostCalendars || initialConnectionPending)
      return;
    // Just after sign-up the cache still holds the anonymous local calendar
    // until useCalendarsQuery refetches. Picking a destination from it sticks.
    if (isSentinelCalendarList(calendars)) return;
    // Wait for the account's page so a kept guest address can give way to
    // an address the account already saved.
    if (isPending) return;
    guestResumeHydratedRef.current = true;
    const hydrated = guestDraftForAuthenticatedHost(
      draft,
      writableCalendars,
      availabilityCalendars,
      serverPage && "suggestedSlug" in serverPage && serverPage.isConfigured
        ? serverPage.suggestedSlug
        : null,
    );
    setForm(hydrated);
    setMinNoticeText(String(hydrated.minNoticeHours));
    setHorizonText(String(hydrated.maxHorizonDays));
    baselineFormRef.current = hydrated;
    setSetupStep("live");
  }, [
    authenticated,
    availabilityCalendars,
    calendars,
    calendarsPending,
    guestMeetingSetupActive,
    initialConnectionPending,
    isPending,
    serverPage,
    waitingForHostCalendars,
    writableCalendars,
  ]);

  const showFirstRunConnectPrompt =
    !guestPreview &&
    !hasHealthyConnection &&
    !initialConnectionPending &&
    isFirstRun;

  const promptSignupBeforeSave = (): boolean => {
    if (!guestPreview) return false;
    if (signupPromptInFlightRef.current || isAuthModalOpen) return true;
    signupPromptInFlightRef.current = true;
    void trackSignupStartedAtClick("meeting_page_setup");
    // Open sign-up over Settings first, then close Settings underneath it.
    // Closing first left the bare calendar on screen while the router loaded.
    void importOrReload(() => import("@web/routers")).then(
      async ({ router }) => {
        await router.navigate({
          to: ".",
          search: (prev: Record<string, unknown>) => ({
            ...prev,
            auth: VIEW_TO_PARAM.signUp,
            meetingPublish: 1,
          }),
        });
        settingsActions.closeSettingsForGuestAuthHandoff();
      },
    );
    return true;
  };

  if (authenticated && profileNotFound) {
    return (
      <div className="flex flex-col items-start gap-3" role="alert">
        <p className="font-medium text-text">Your sign-in didn't finish.</p>
        <p className="text-sm text-text-muted">
          Log out and sign in again to finish setting up your account. Your
          meeting setup draft stays in this browser.
        </p>
        <button
          className="c-focus-ring min-h-11 rounded bg-accent px-4 font-medium text-on-accent text-sm hover:bg-accent-hover"
          onClick={openLogoutConfirmation}
          type="button"
        >
          Log out to retry
        </button>
      </div>
    );
  }

  if (initialConnectionPending) {
    return initialSyncExpired ? (
      <div className="flex flex-col items-start gap-3" role="alert">
        <p className="font-medium text-text">
          Your calendars are taking longer than expected.
        </p>
        <p className="text-sm text-text-muted">
          Try checking again. No need to connect an account twice.
        </p>
        <button
          className="c-focus-ring min-h-11 rounded bg-accent px-4 font-medium text-on-accent text-sm hover:bg-accent-hover"
          onClick={() => {
            setInitialSyncExpired(false);
            void refreshUserMetadata();
            void refetchCalendars();
          }}
          type="button"
        >
          Check again
        </button>
      </div>
    ) : (
      <div aria-busy="true" className="flex flex-col gap-2" role="status">
        <p className="font-medium text-text">Getting your calendars ready…</p>
        <p className="text-sm text-text-muted">This can take a moment.</p>
      </div>
    );
  }

  if (showFirstRunConnectPrompt) {
    return <BookingConnectPrompt />;
  }

  // A live page's status decides which notice sits above the fields, and a
  // blocker can run several lines or carry Reconnect buttons. Hold the form
  // until that answer lands so the fields appear once, already in place,
  // instead of sliding down under the host's pointer.
  const isAwaitingLiveStatus =
    hasHealthyConnection && isLive && statusQuery.isPending;

  if (isSeedingForm || isAwaitingLiveStatus) {
    return <MeetSettingsLoading />;
  }

  const savedPage = isSavedBookingPage(serverPage) ? serverPage : null;
  const savedSlug = isConfiguredBookingPage(serverPage)
    ? slugFromAdminBookingPage(serverPage)
    : null;
  const addressPrefix = bookingAddressPrefix(savedPage?.bookingUrl ?? null);
  const addressPreview = form.slug ? `${addressPrefix}${form.slug}` : null;
  const destinationCalendar = writableCalendars.find(
    (calendar) => calendar.id === form.destinationCalendarId,
  );
  const updateForm = (patch: Partial<AdminPutBookingPageInput>) => {
    setForm((current) => ({ ...current, ...patch }));
    setSaveError(null);
  };

  const handleDestinationChange = (destinationCalendarId: CalendarId) => {
    setForm((current) => ({
      ...current,
      destinationCalendarId,
      blockingCalendarIds: defaultBlockingCalendarIdsForDestination(
        destinationCalendarId,
        availabilityCalendars,
      ),
    }));
    setSaveError(null);
  };

  const toggleBlockingCalendar = (calendarId: CalendarId, checked: boolean) => {
    if (checked) {
      optedOutBlockingRef.current.delete(calendarId);
    } else {
      optedOutBlockingRef.current.add(calendarId);
    }
    setForm((current) => {
      const next = new Set(current.blockingCalendarIds);
      if (checked) next.add(calendarId);
      else next.delete(calendarId);
      return {
        ...current,
        blockingCalendarIds: [...next],
      };
    });
    setSaveError(null);
  };

  const submit = (
    enabled: boolean,
    options?: { silent?: boolean; fromSetupGoLive?: boolean },
  ) => {
    if (promptSignupBeforeSave()) return;
    const invalidPaymentInput = invalidPaymentInputs.values().next().value;
    if (invalidPaymentInput !== undefined) {
      setSaveError({
        message: "Correct the highlighted payment settings before saving.",
      });
      document.getElementById(invalidPaymentInput)?.focus();
      return;
    }
    const error = validateBookingForm({
      enabling: enabled,
      form,
      horizonInvalid,
      minNoticeInvalid,
      writableCalendars,
    });
    if (error) {
      setSaveError(error);
      return;
    }
    setSaveError(null);
    const wasLive = isLive;
    const silent = options?.silent === true;
    if (silent && setupStep == null) focusSwitchAfterSetupRef.current = true;
    // A price input may be temporarily empty while the host replaces its
    // value. Keep the existing policy in their draft until Save commits a
    // genuinely free meeting type, then omit the paid-only policy.
    const meetingTypes = form.meetingTypes?.map((type) =>
      type.paymentPrice || type.cancellationPolicy === undefined
        ? type
        : { ...type, cancellationPolicy: undefined },
    );
    saveMutation.mutate(
      { ...form, enabled, ...(meetingTypes ? { meetingTypes } : {}) },
      {
        onError: (mutationError) => {
          if (silent && setupStep == null) {
            focusSwitchAfterSetupRef.current = false;
          }
          if (options?.fromSetupGoLive === true) {
            trackBookingSetupSaveFailed(
              bookingSetupSaveFailureReason(mutationError),
              { step: "live" },
            );
          }
          const inline = bookingSaveErrorInline(mutationError);
          if (inline) setSaveError(inline);
          // A guest picks the address before sign-up, so go-live is the first
          // PUT that can report it taken. Fix it where it was chosen.
          if (
            options?.fromSetupGoLive === true &&
            inline?.field === "address"
          ) {
            setSetupStep("address");
          }
        },
        onSuccess: (page) => {
          if (options?.fromSetupGoLive === true) {
            trackBookingSetupSaveSucceeded("live");
            trackBookingSetupStepCompleted("live");
          }
          if (!enabled) {
            if (!silent) {
              showStatusToast(
                "booking-link-copied",
                wasLive
                  ? "Meeting page turned off."
                  : "Saved. Turn on your meeting page to share the link.",
              );
            }
            return;
          }
          if (!wasLive) {
            track("booking_page_enabled", {
              first_time:
                savedPage == null || options?.fromSetupGoLive === true,
            });
          }
          if (setupStep != null) {
            setSetupStep(null);
            focusSwitchAfterSetupRef.current = true;
          }
          clearGuestMeetingSetupDraft();
          settingsActions.clearGuestMeetingSetup();
          if (!isSavedBookingPage(page)) return;
          if (wasLive) {
            if (!silent)
              showStatusToast("booking-link-copied", "Changes saved.");
            return;
          }
          copyMeetingLinkThenToast(page.bookingUrl, {
            onCopy: "Your meeting page is live. Link copied.",
            onFail: "Live. Use Copy to share your link.",
          });
        },
      },
    );
  };

  const unavailableBlockers =
    calendarsLoaded && isConfiguredBookingPage(serverPage)
      ? serverPage.blockingCalendarIds.filter(
          (id) =>
            !isPlaceholderDestinationCalendar(id) &&
            !availabilityCalendars.some((c) => c.id === id),
        )
      : [];
  const forceOpenMoreOptions =
    calendlyIntent ||
    unavailableBlockers.length > 0 ||
    minNoticeInvalid ||
    horizonInvalid ||
    (saveError?.field != null && MORE_OPTIONS_FIELDS.has(saveError.field));

  const handleSetupBack = () => {
    guestAddress.reset();
    setSetupStep((current) => {
      if (current == null) return current;
      return prevSetupStep(current, writableCalendars.length) ?? current;
    });
    setSaveError(null);
  };

  const advanceSetupStep = () => {
    setSetupStep((current) => {
      if (current == null) return current;
      return nextSetupStep(current, writableCalendars.length) ?? current;
    });
  };

  const handleSetupContinue = () => {
    if (
      setupStep == null ||
      saveMutation.isPending ||
      guestAddress.status === "checking"
    )
      return;
    setSaveError(null);

    if (setupStep === "address") {
      trackBookingSetupAddressInteraction(
        guestPreview && guestAddress.status === "unknown"
          ? "continue_anyway"
          : "continue",
        guestPreview,
      );
      const parseMessage = bookingSlugParseMessage(form.slug);
      if (parseMessage) {
        trackBookingSetupSaveFailed("validation", { step: "address" });
        setSaveError({ field: "address", message: parseMessage });
        return;
      }
      if (guestPreview) {
        const advanceGuestAddress = () => {
          guestAddress.reset();
          trackBookingSetupStepCompleted("address");
          advanceSetupStep();
        };
        if (guestAddress.status === "unknown") {
          // The visitor explicitly chose to continue without a network hint.
          advanceGuestAddress();
          return;
        }
        void guestAddress.check(form.slug ?? "").then((result) => {
          if (result === "available") advanceGuestAddress();
          if (result === "unknown") {
            trackBookingSetupAddressInteraction("check_unavailable", true);
          }
          if (result === "taken") {
            trackBookingSetupSaveFailed("slug_taken", { step: "address" });
            setSaveError({
              field: "address",
              message: BOOKING_SAVE_ERROR_COPY.SLUG_TAKEN,
            });
          }
        });
        return;
      }
      void saveMutation
        .mutateAsync({ ...form, enabled: false })
        .then((page) => {
          seededPageRef.current = page;
          trackBookingSetupSaveSucceeded("address");
          trackBookingSetupStepCompleted("address");
          advanceSetupStep();
        })
        .catch((mutationError) => {
          trackBookingSetupSaveFailed(
            bookingSetupSaveFailureReason(mutationError),
            { step: "address" },
          );
          const inline = bookingSaveErrorInline(mutationError);
          if (inline) setSaveError(inline);
        });
      return;
    }

    if (setupStep === "hours") {
      if (form.weeklyAvailability.length === 0) {
        setSaveError({
          field: "hours",
          message: "Add weekly hours before turning on your meeting page.",
        });
        return;
      }
      trackBookingSetupStepCompleted("hours");
      advanceSetupStep();
      return;
    }

    if (setupStep === "duration") {
      if (
        !form.weeklyAvailability.some(
          ({ start, end }) =>
            localTimeToMinutes(end) - localTimeToMinutes(start) >=
            form.durationMinutes,
        )
      ) {
        setSaveError({
          field: "duration",
          message:
            "This meeting is longer than any of your weekly time blocks. Choose a shorter meeting or go back to add more time.",
        });
        return;
      }
      trackBookingSetupStepCompleted("duration");
      advanceSetupStep();
      return;
    }

    if (setupStep === "destination") {
      if (writableCalendars.length === 0) return;
      trackBookingSetupStepCompleted("destination");
      advanceSetupStep();
      return;
    }

    if (setupStep === "live") {
      if (promptSignupBeforeSave()) return;
      submit(true, { fromSetupGoLive: true });
      return;
    }
  };

  if (setupStep != null) {
    const parseMessage = bookingSlugParseMessage(form.slug);
    const addressSetupError =
      setupStep === "address" &&
      saveError?.field === "address" &&
      (parseMessage == null || saveError.message !== parseMessage)
        ? saveError.message
        : null;
    const wizardSetupError =
      setupStep !== "address" ? (saveError?.message ?? null) : null;

    return (
      <BookingSetupWizard
        bookingUrl={savedPage?.bookingUrl ?? null}
        continueRef={setupContinueRef}
        destinationCalendar={destinationCalendar}
        forceAddressInvalid={saveError?.field === "address"}
        form={form}
        isPending={saveMutation.isPending || guestAddress.status === "checking"}
        addressCheckStatus={guestPreview ? guestAddress.status : "idle"}
        onAddressChange={(nextSlug) => {
          if (nextSlug !== form.slug) guestAddress.reset();
          updateForm({ slug: nextSlug });
        }}
        calendlyIntent={calendlyIntent}
        allowCalendlyToken={authenticated && !guestPreview}
        onImport={updateForm}
        onImportApplied={markCalendlyImport}
        onBack={handleSetupBack}
        onContinue={handleSetupContinue}
        onDestinationChange={handleDestinationChange}
        onDurationChange={(durationMinutes) =>
          updateForm(setMeetingTypeDuration(form, 0, durationMinutes))
        }
        onHoursChange={(weeklyAvailability) =>
          updateForm({ weeklyAvailability })
        }
        setupError={addressSetupError ?? wizardSetupError}
        setupEmailConfirmationRequired={
          setupStep !== "address" &&
          saveError?.emailConfirmationRequired === true
        }
        setupStep={setupStep}
        syncConnections={connections}
        guestGoLive={guestPreview}
        writableCalendarCount={writableCalendars.length}
        writableCalendars={writableCalendars}
      />
    );
  }

  return (
    <>
      <fieldset disabled={saveMutation.isPending}>
        {/* Use a real flex container inside fieldset so the minimum height
            holds Save at the dialog edge while payment/status data loads. */}
        <div
          className={
            expandedShareActions
              ? "flex flex-col gap-1.5"
              : "flex flex-col gap-1.5 sm:min-h-[calc(90vh-5rem)] sm:gap-1"
          }
        >
          <BookingStatusHeader
            addressPreview={addressPreview}
            aggregateState={googleConnectionState}
            savedUrl={savedMeetingLinkUrl(serverPage)}
            calendars={calendars}
            connections={connections}
            hasHealthyConnection={hasHealthyConnection}
            isLive={isLive}
            isPending={saveMutation.isPending}
            onToggle={(next) => submit(next)}
            status={statusQuery.data}
            statusFailed={statusQuery.isError}
            statusChecking={statusQuery.isFetching}
            onRetryStatus={() => void statusQuery.refetch()}
          />

          {saveError?.emailConfirmationRequired ? (
            <EmailConfirmationRequiredNotice message={saveError.message} />
          ) : null}

          {access.kind === "server" &&
          access.isCardlessTrial &&
          access.trialEndsAt ? (
            <p className="text-sm text-text-muted">
              Your Pro trial ends{" "}
              {new Date(access.trialEndsAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
              . Free meeting types remain available if your page is ready. New
              paid bookings may pause when your paid access ends.
            </p>
          ) : null}
          {savedSlug != null ? (
            <BookingMeetingLinkField
              bookingUrl={savedPage?.bookingUrl ?? null}
              expandedShareActions={expandedShareActions}
              forceInvalid={saveError?.field === "address"}
              onChange={(nextSlug) => updateForm({ slug: nextSlug })}
              savedSlug={savedSlug}
              shareReady={statusQuery.data?.bookable !== false}
              showOpen={isLive}
              slug={form.slug ?? ""}
            />
          ) : null}
          {savedSlug != null &&
          ((isLive && savedPage?.bookingUrl) || !isFreeMeet) ? (
            <BookingShareActions
              bookingUrl={
                isLive &&
                savedSlug === form.slug &&
                statusQuery.data?.bookable !== false
                  ? (savedPage?.bookingUrl ?? null)
                  : null
              }
              density={expandedShareActions ? "default" : "settings"}
              messageReady={
                statusQuery.data?.bookable === true && !statusQuery.isError
              }
              showOneTimeLink={!isFreeMeet}
            />
          ) : null}

          <BookingMeetingTypesField
            savedPage={isLive ? savedPage : null}
            form={form}
            invalid={saveError?.field === "duration"}
            onChange={updateForm}
          />

          {authenticated && !guestPreview ? (
            <MeetPaymentSettings
              form={form}
              enabled={Boolean(savedPage)}
              savedPage={savedPage}
              isBookable={
                statusQuery.data?.bookable === true && !statusQuery.isError
              }
              onChange={updateForm}
              onInvalidChange={reportInvalidPaymentInput}
            />
          ) : null}

          <div className="flex flex-col gap-1" {...bookingFieldAttrs("hours")}>
            <BookingWeeklyHoursEditor
              compact={!expandedShareActions}
              onChange={(weeklyAvailability) =>
                updateForm({ weeklyAvailability })
              }
              value={form.weeklyAvailability}
            />
          </div>

          <BookingMoreOptions forceOpen={forceOpenMoreOptions}>
            <BookingCalendlyImport
              allowToken={authenticated && !guestPreview}
              form={form}
              onChange={updateForm}
              onApplied={markCalendlyImport}
              initiallyOpen={calendlyIntent}
              isPublished={isLive}
            />

            <div>
              <BookingFieldLabel htmlFor="booking-destination-calendar">
                Destination calendar
              </BookingFieldLabel>
              <BookingDestinationCalendarField
                connections={connections}
                field="destination"
                id="booking-destination-calendar"
                onChange={handleDestinationChange}
                value={form.destinationCalendarId}
                writableCalendars={writableCalendars}
              />
            </div>

            <div className="min-w-0" {...bookingFieldAttrs("timezone")}>
              <BookingTimezoneField
                onChange={(timeZone) => updateForm({ timeZone })}
                timeZone={form.timeZone}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <BookingNumberField
                  field="notice"
                  id="booking-min-notice"
                  invalid={minNoticeInvalid}
                  invalidMessage={`Enter 0 to ${BOOKING_MAX_MIN_NOTICE_HOURS} hours.`}
                  label="Minimum notice (hours)"
                  max={BOOKING_MAX_MIN_NOTICE_HOURS}
                  min={0}
                  onChange={(raw) => {
                    setMinNoticeText(raw);
                    const parsed = parseBookingCount(raw, MIN_NOTICE_BOUNDS);
                    if (parsed !== null) {
                      updateForm({ minNoticeHours: parsed });
                    }
                  }}
                  value={minNoticeText}
                />
              </div>
              <div className="min-w-0">
                <BookingNumberField
                  field="horizon"
                  id="booking-max-horizon"
                  invalid={horizonInvalid}
                  invalidMessage={`Enter 1 to ${BOOKING_MAX_HORIZON_DAYS} days.`}
                  label="Maximum horizon (days)"
                  max={BOOKING_MAX_HORIZON_DAYS}
                  min={1}
                  onChange={(raw) => {
                    setHorizonText(raw);
                    const parsed = parseBookingCount(raw, HORIZON_BOUNDS);
                    if (parsed !== null) {
                      updateForm({ maxHorizonDays: parsed });
                    }
                  }}
                  value={horizonText}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <BookingSelectField
                  field="buffer"
                  id="booking-buffer"
                  label="Buffer between meetings"
                  onChange={(value) =>
                    updateForm({
                      meetingBufferMinutes: BookingBufferMinutesSchema.parse(
                        Number(value),
                      ),
                    })
                  }
                  options={BUFFER_OPTIONS}
                  value={String(form.meetingBufferMinutes)}
                />
              </div>
              <div className="min-w-0">
                <BookingSelectField
                  field="daily-limit"
                  id="booking-daily-limit"
                  label="Max meetings per day"
                  onChange={(value) =>
                    updateForm({
                      dailyBookingLimit: value === "" ? null : Number(value),
                    })
                  }
                  options={DAILY_LIMIT_OPTIONS}
                  value={
                    form.dailyBookingLimit === null
                      ? ""
                      : String(form.dailyBookingLimit)
                  }
                />
              </div>
            </div>

            <BookingTimeOffField
              onChange={(timeOff) => updateForm({ timeOff })}
              timeZone={form.timeZone}
              value={form.timeOff}
            />

            <div>
              <BookingFieldLabel htmlFor="booking-meeting-location">
                Location
              </BookingFieldLabel>
              <input
                {...bookingFieldAttrs("location")}
                aria-describedby="booking-meeting-location-hint"
                className={`${BOOKING_TEXT_INPUT_CLASS_NAME} w-full`}
                id="booking-meeting-location"
                maxLength={BOOKING_MEETING_LOCATION_MAX_LENGTH}
                onChange={(event) =>
                  updateForm({ meetingLocation: event.target.value || null })
                }
                placeholder="Optional, for example: 12 Main St or +1 555 0100"
                type="text"
                value={form.meetingLocation ?? ""}
              />
              <p
                className="mt-1 text-sm text-text-muted"
                id="booking-meeting-location-hint"
              >
                For in-person or phone meetings. Guests see it instead of a
                video link.
              </p>
            </div>

            {authenticated ? <BookingZoomField /> : null}

            <div>
              <BookingFieldLabel htmlFor="booking-guest-question">
                Question for guests
              </BookingFieldLabel>
              <input
                {...bookingFieldAttrs("question")}
                className={`${BOOKING_TEXT_INPUT_CLASS_NAME} w-full`}
                id="booking-guest-question"
                maxLength={BOOKING_GUEST_QUESTION_MAX_LENGTH}
                onChange={(event) =>
                  updateForm({ guestQuestion: event.target.value || null })
                }
                placeholder="Optional, for example: What should we cover?"
                type="text"
                value={form.guestQuestion ?? ""}
              />
            </div>

            <BookingGuestQuestionsField
              form={form}
              invalid={saveError?.field === "guest-questions"}
              onChange={updateForm}
            />

            <div>
              <BookingFieldLabel htmlFor="booking-after-booking-url">
                After booking, send guests to
              </BookingFieldLabel>
              <input
                {...bookingFieldAttrs("after-booking")}
                aria-describedby="booking-after-booking-url-hint"
                aria-invalid={saveError?.field === "after-booking" || undefined}
                className={`${BOOKING_TEXT_INPUT_CLASS_NAME} w-full`}
                id="booking-after-booking-url"
                maxLength={BOOKING_AFTER_BOOKING_URL_MAX_LENGTH}
                onChange={(event) =>
                  updateForm({ afterBookingUrl: event.target.value || null })
                }
                placeholder="Optional, for example: https://forms.example.com/intake"
                type="url"
                value={form.afterBookingUrl ?? ""}
              />
              <p
                className="mt-1 text-sm text-text-muted"
                id="booking-after-booking-url-hint"
              >
                An intake form or payment link. Guests see a Continue button
                after they book.
              </p>
            </div>

            <p className="text-sm text-text-muted">
              Compass emails a reminder to you and your guest before each
              meeting.
            </p>
            <BookingCheckboxRow
              checked={form.guestEmails}
              onChange={(guestEmails) => updateForm({ guestEmails })}
            >
              Send guests a thank-you email after the meeting, with a link to
              book again
            </BookingCheckboxRow>

            {access.kind === "server" &&
            (access.status === "active" || access.status === "past_due") &&
            !access.isReadOnly ? (
              <BookingCheckboxRow
                checked={form.hideInviteAttribution ?? false}
                onChange={(hideInviteAttribution) =>
                  updateForm({ hideInviteAttribution })
                }
              >
                Remove the Compass Meetings line from your booking page and
                invitations
              </BookingCheckboxRow>
            ) : null}

            <BookingBlockingCalendarsField
              availabilityCalendars={availabilityCalendars}
              blockingCalendarIds={form.blockingCalendarIds}
              connections={connections}
              unavailableCalendars={unavailableBlockers.map((id) => ({
                id,
                name:
                  calendars.find((c) => c.id === id)?.name ??
                  `Calendar ending in ${id.slice(-6)}`,
              }))}
              onToggle={toggleBlockingCalendar}
            />
          </BookingMoreOptions>

          <BookingSaveBar
            error={
              saveError?.emailConfirmationRequired
                ? null
                : (saveError?.message ?? null)
            }
            isPending={saveMutation.isPending}
            onSubmit={() => submit(savedPage?.enabled ?? false)}
          />
        </div>
      </fieldset>
      {authenticated && !guestPreview && savedPage != null ? (
        <BookingBrandingSettings />
      ) : null}
      {isLive && savedPage?.bookingUrl ? (
        <details
          open={calendlyIntent || undefined}
          className="rounded-md border border-border p-3 text-sm"
        >
          <summary className="cursor-pointer font-medium">
            Switch from Calendly safely
          </summary>
          <div className="mt-3">
            <CalendlyCutoverPreview initialCompassUrl={savedPage.bookingUrl} />
          </div>
        </details>
      ) : null}
      <DiscardUnsavedChangesDialog
        isOpen={isConfirmOpen}
        onCancel={() => setIsConfirmOpen(false)}
        onDiscard={() => {
          setIsConfirmOpen(false);
          onDiscardUnsaved?.();
        }}
      />
    </>
  );
}
