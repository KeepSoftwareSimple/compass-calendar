import { PublicBookingApi } from "@booking-web/api/public-booking.api";
import { getErrorStatus } from "@booking-web/api/public-booking-http";
import {
  MEET_PAYMENT_STORAGE_KEY,
  makeMeetCheckoutToken,
} from "@booking-web/booking/meet-checkout.util";
import {
  type PublicBookingGuestDetails,
  type PublicBookingGuestFormValues,
} from "@booking-web/booking/PublicBookingGuestForm";
import {
  isPublicBookingConflictError,
  prefetchPublicBookingMonth,
  resolveNextAvailableBookingDate,
  useCreatePublicBookingReservationMutation,
  usePrefetchAdjacentBookingMonths,
  usePublicBookingPageQuery,
  usePublicBookingSlotsQuery,
} from "@booking-web/booking/public-booking.query";
import { PUBLIC_BOOKING_SLOT_CONFLICT } from "@booking-web/booking/public-booking.view";
import {
  PUBLIC_BOOKING_GUEST_HORIZON_EMPTY,
  PUBLIC_BOOKING_GUEST_OFFERED_EMPTY,
  PUBLIC_BOOKING_OWNER_HORIZON_EMPTY,
  PUBLIC_BOOKING_OWNER_NO_WEEKLY_HOURS,
  PUBLIC_BOOKING_OWNER_OFFERED_EMPTY,
} from "@booking-web/booking/public-booking-empty-state.copy";
import {
  optionalMeetingTypeId,
  selectPublicMeetingType,
} from "@booking-web/booking/public-booking-meeting-types";
import { rememberOneTimeToken } from "@booking-web/booking/public-booking-one-time-link";
import {
  type PublicBookingSearch,
  tokenFromGuestActionUrl,
} from "@booking-web/booking/public-booking-search";
import {
  ownerHasWeeklyBookingHours,
  usePublicBookingOwnerSettings,
} from "@booking-web/booking/use-public-booking-owner-settings";
import { usePublicBookingPageOwner } from "@booking-web/booking/use-public-booking-page-owner";
import {
  usePublicBookingSelectionKeys,
  usePublicBookingSlotSelection,
} from "@booking-web/booking/use-public-booking-slot-selection";
import { ROOT_ROUTES } from "@booking-web/common/constants/routes";
import { useBookingShortcut } from "@booking-web/shortcuts/useBookingShortcut";
import {
  bookingSlotsOutcome,
  bookingSubmitFailureReason,
  trackBookingDetailsReached,
  trackBookingSlotSelected,
  trackBookingSlotsLoaded,
  trackBookingSubmitFailed,
} from "@booking-web/telemetry/guest-booking-funnel";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { CreateBookingReservationInputSchema } from "@core/types/booking.contracts";
import { track } from "@web/auth/posthog/track";

const EMPTY_GUEST_DETAILS: PublicBookingGuestDetails = {
  guestName: "",
  guestEmail: "",
  notes: "",
  answers: {},
};

/** Sends only answered questions, and nothing at all when there are none. */
const guestAnswersInput = (answers: Record<string, string>) => {
  const filled = Object.entries(answers)
    .filter(([, value]) => value.trim() !== "")
    .map(([questionId, value]) => ({ questionId, value }));
  return filled.length > 0 ? { answers: filled } : {};
};

const trackOnce = (
  seen: { current: string | null },
  key: string,
  emit: () => void,
) => {
  if (seen.current === key) return;
  seen.current = key;
  emit();
};

/**
 * All state and behavior of the guest booking flow. The shared slot picker
 * lives in `usePublicBookingSlotSelection`; what stays here is the details
 * step, the 409 conflict handling, and confirming the reservation.
 */
export function usePublicBookingFlow() {
  const { username } = useParams({ from: ROOT_ROUTES.BOOK });
  const slug = username ?? "";
  const navigate = useNavigate();
  const search: PublicBookingSearch = useSearch({ from: ROOT_ROUTES.BOOK });
  const queryClient = useQueryClient();

  const keys = usePublicBookingSelectionKeys(search);
  const { guestTimeZone, monthKey, selectedSlotStart } = keys;

  // Before the first request, so page, slots, and booking all carry it.
  rememberOneTimeToken(slug, search.once);
  const pageQuery = usePublicBookingPageQuery(slug);
  const meetingType = pageQuery.data
    ? selectPublicMeetingType(
        pageQuery.data,
        search.type,
        selectedSlotStart === null,
      )
    : null;
  // Before page meta lands, trust `?type=` so the first month still loads in
  // parallel; the server rejects an unknown id without offering another type.
  const slotsTypeId = meetingType ? meetingType.requestTypeId : search.type;
  const durationMinutes =
    meetingType?.selected.durationMinutes ?? pageQuery.data?.durationMinutes;
  const slotsQuery = usePublicBookingSlotsQuery(
    slug,
    monthKey,
    pageQuery.data?.maxHorizonDays,
    guestTimeZone,
    slotsTypeId,
  );
  const createReservation = useCreatePublicBookingReservationMutation(slug);

  const [guestDetails, setGuestDetails] = useState<PublicBookingGuestDetails>(
    () => ({
      ...EMPTY_GUEST_DETAILS,
      guestName: search.name ?? "",
      guestEmail: search.email ?? "",
    }),
  );
  // "Change time" shows the picker with the chosen slot still highlighted, so
  // the slot stays in the URL and only this local flag flips the view.
  const [changingTime, setChangingTime] = useState(false);
  const detailsHeadingRef = useRef<HTMLHeadingElement>(null);
  const [startingCheckout, setStartingCheckout] = useState(false);
  const checkoutAttempt = useRef<{ key: string; token: string } | null>(null);
  const submitInFlightRef = useRef(false);
  const slotsOutcomeKeyRef = useRef<string | null>(null);
  const selectedSlotTrackedRef = useRef<string | null>(null);
  const detailsTrackedRef = useRef<string | null>(null);

  const showDetailsStep =
    selectedSlotStart !== null && !changingTime && !slotsQuery.isError;
  const isPageOwner = usePublicBookingPageOwner(slug);
  const ownerSettingsQuery = usePublicBookingOwnerSettings(
    isPageOwner === true,
  );
  const ownerWeeklyHours = ownerHasWeeklyBookingHours(ownerSettingsQuery.data);

  const resolveHorizonEmptyMessage = useCallback(
    (horizonDays: number): string | null => {
      // A shared-times link offers only the host's picks: weekly hours and
      // the horizon have nothing to do with why it's empty.
      if (pageQuery.data?.offeredTimes) {
        return isPageOwner === true
          ? PUBLIC_BOOKING_OWNER_OFFERED_EMPTY
          : PUBLIC_BOOKING_GUEST_OFFERED_EMPTY(pageQuery.data.hostDisplayName);
      }
      if (isPageOwner !== true) {
        return PUBLIC_BOOKING_GUEST_HORIZON_EMPTY(horizonDays);
      }
      if (ownerWeeklyHours === undefined) {
        return null;
      }
      if (ownerWeeklyHours === false) {
        return PUBLIC_BOOKING_OWNER_NO_WEEKLY_HOURS;
      }
      return PUBLIC_BOOKING_OWNER_HORIZON_EMPTY(horizonDays);
    },
    [isPageOwner, ownerWeeklyHours, pageQuery.data],
  );

  const selection = usePublicBookingSlotSelection({
    search,
    keys,
    slotsQuery,
    horizonDays: pageQuery.data?.maxHorizonDays ?? null,
    horizonScanKey: `${monthKey}:${slotsTypeId ?? ""}`,
    pickerFocusSuspended: showDetailsStep,
    resolveHorizonEmptyMessage,
    prefetchMonth: (nextMonthKey, maxHorizonDays) => {
      void prefetchPublicBookingMonth(
        queryClient,
        slug,
        nextMonthKey,
        guestTimeZone,
        maxHorizonDays,
        slotsTypeId,
      );
    },
    resolveNextAvailableDate: (afterDateKey, todayKey, maxHorizonDays) =>
      resolveNextAvailableBookingDate(
        queryClient,
        slug,
        monthKey,
        afterDateKey,
        guestTimeZone,
        todayKey,
        maxHorizonDays,
        slotsTypeId,
      ),
  });
  const { alertMessage, setAlertMessage, updateSearch } = selection;

  // biome-ignore lint/correctness/useExhaustiveDependencies: jump remounts the details heading
  useEffect(() => {
    if (showDetailsStep) {
      detailsHeadingRef.current?.focus();
    }
  }, [monthKey, search.date, showDetailsStep]);

  usePrefetchAdjacentBookingMonths(
    slug,
    monthKey,
    guestTimeZone,
    pageQuery.data?.maxHorizonDays,
    pageQuery.isSuccess && pageQuery.data.enabled && slotsQuery.isSuccess,
    slotsTypeId,
  );

  useEffect(() => {
    if (durationMinutes == null) return;
    const outcome = bookingSlotsOutcome({
      bookable: slotsQuery.data?.bookable,
      slotCount: slotsQuery.data?.slots.length ?? 0,
      isError: slotsQuery.isError,
    });
    if (outcome == null) return;
    trackOnce(slotsOutcomeKeyRef, `${slug}:${monthKey}:${outcome}`, () => {
      trackBookingSlotsLoaded(outcome, { duration_minutes: durationMinutes });
    });
  }, [monthKey, durationMinutes, slug, slotsQuery.data, slotsQuery.isError]);

  useEffect(() => {
    if (!selectedSlotStart || pageQuery.data == null) return;
    trackOnce(selectedSlotTrackedRef, `${slug}:${selectedSlotStart}`, () => {
      trackBookingSlotSelected({
        duration_minutes: durationMinutes ?? pageQuery.data.durationMinutes,
        timezone_differs: guestTimeZone !== pageQuery.data.timeZone,
      });
    });
  }, [durationMinutes, guestTimeZone, pageQuery.data, selectedSlotStart, slug]);

  useEffect(() => {
    if (!showDetailsStep || !selectedSlotStart || pageQuery.data == null) {
      return;
    }
    trackOnce(detailsTrackedRef, `${slug}:${selectedSlotStart}`, () => {
      trackBookingDetailsReached({
        duration_minutes: durationMinutes ?? pageQuery.data.durationMinutes,
        timezone_differs: guestTimeZone !== pageQuery.data.timeZone,
      });
    });
  }, [
    durationMinutes,
    guestTimeZone,
    pageQuery.data,
    selectedSlotStart,
    showDetailsStep,
    slug,
  ]);

  // 409 only: keep typed details while they pick another slot. Other alerts
  // (empty horizon, confirm failure) must not open the guest form.
  const showConflictForm =
    !showDetailsStep && alertMessage === PUBLIC_BOOKING_SLOT_CONFLICT;

  const handleSelectSlot = (slotStart: string) => {
    setChangingTime(false);
    selection.handleSelectSlot(slotStart);
  };

  const handleMonthChange = (nextMonthKey: string) => {
    setChangingTime(false);
    selection.handleMonthChange(nextMonthKey);
  };

  /** A new type has different open times, so any picked slot is dropped. */
  const handleSelectMeetingType = (id: string) => {
    if (!meetingType || id === meetingType.selected.id) return;
    setChangingTime(false);
    setAlertMessage(null);
    updateSearch({
      type: optionalMeetingTypeId(meetingType.types, id),
      slot: undefined,
    });
  };

  const handleChangeTime = () => {
    selection.requestPickerFocus();
    setChangingTime(true);
  };

  // Escape on Your details is the keyboard equivalent of Change time.
  // OverlayPanel (timezone) holds the app lock, so ignoreAppLock stays false.
  // Slot-list Escape is owned by PublicBookingSlotPicker, not this shortcut.
  useBookingShortcut(
    "Escape",
    (event) => {
      event.preventDefault();
      handleChangeTime();
    },
    { enabled: showDetailsStep, ignoreInputs: false },
  );

  const handleSubmit = async (values: PublicBookingGuestFormValues) => {
    if (
      !selectedSlotStart ||
      !meetingType ||
      slotsQuery.isError ||
      submitInFlightRef.current
    ) {
      return;
    }

    submitInFlightRef.current = true;
    setAlertMessage(null);
    const selection = meetingType;
    const durationMinutes = selection.selected.durationMinutes;

    try {
      const input = CreateBookingReservationInputSchema.parse({
        slotStart: selectedSlotStart,
        guestName: values.guestName,
        guestEmail: values.guestEmail,
        notes: values.notes || undefined,
        ...guestAnswersInput(values.answers),
        guestTimeZone: values.guestTimeZone,
        durationMinutes,
        meetingTypeId: selection.selected.id,
      });
      const price = selection.selected.paymentPrice;
      if (price) {
        setStartingCheckout(true);
        const key = JSON.stringify([slug, input, price.amountMinor]);
        const saved = checkoutAttempt.current;
        const token =
          saved?.key === key ? saved.token : makeMeetCheckoutToken();
        checkoutAttempt.current = { key, token };
        // Abort before payment if this tab cannot persist its return state.
        sessionStorage.setItem(MEET_PAYMENT_STORAGE_KEY, token);
        const url = await PublicBookingApi.beginCheckout(
          slug,
          input,
          token,
          price,
        );
        window.location.assign(url);
        return;
      }
      const result = await createReservation.mutateAsync(input);
      track("booking_reservation_created", {
        duration_minutes: durationMinutes,
      });
      const token = tokenFromGuestActionUrl(result.cancelUrl);
      await navigate({
        to: ROOT_ROUTES.BOOK_CONFIRMED,
        params: { reservationId: result.reservationId },
        search: token ? { token } : undefined,
        // History state still carries the absolute cancel and reschedule URLs
        // from confirm. The permalink also writes `?token=` so a reload or
        // bookmark keeps guest actions and edit without publishing the token
        // on the public GET.
        state: {
          cancelUrl: result.cancelUrl,
          rescheduleUrl: result.rescheduleUrl,
        } as never,
      });
    } catch (error) {
      trackBookingSubmitFailed(bookingSubmitFailureReason(error), {
        duration_minutes: durationMinutes,
      });
      if (selection.selected.paymentPrice) {
        if (isPublicBookingConflictError(error)) {
          await pageQuery.refetch();
          await slotsQuery.refetch();
        }
        setAlertMessage(
          "Could not open checkout. Check the meeting price and time, then try again.",
        );
        return;
      }
      if (isPublicBookingConflictError(error)) {
        setAlertMessage(PUBLIC_BOOKING_SLOT_CONFLICT);
        setChangingTime(false);
        updateSearch({ slot: undefined });
        await slotsQuery.refetch();
        return;
      }
      if (getErrorStatus(error) === 404) {
        // The host disabled the page mid-flow; the refetch flips the whole
        // page to its not-found state.
        setAlertMessage("This meeting page is no longer available.");
        await pageQuery.refetch();
        return;
      }
      setAlertMessage("Could not confirm this meeting. Please try again.");
    } finally {
      submitInFlightRef.current = false;
      setStartingCheckout(false);
    }
  };

  return {
    pageQuery,
    slotsQuery,
    createReservation,
    startingCheckout,
    guestTimeZone,
    meetingType,
    unavailableType: Boolean(
      search.type && pageQuery.data?.enabled && !meetingType,
    ),
    genericSearch: { tz: search.tz, once: search.once },
    monthKey,
    selectedSlotStart,
    selectedDateKey: selection.selectedDateKey,
    guestDetails,
    setGuestDetails,
    alertMessage,
    showDetailsStep,
    showConflictForm,
    slotsPending: selection.slotsPending,
    slotsError: selection.slotsError,
    slotsFetching: selection.slotsFetching,
    alertRef: selection.alertRef,
    detailsHeadingRef,
    pickerHeadingRef: selection.pickerHeadingRef,
    handleSelectSlot,
    handleSelectDay: selection.handleSelectDay,
    handleMonthChange,
    handleTimeZoneChange: selection.handleTimeZoneChange,
    handleChangeTime,
    handleSelectMeetingType,
    handlePrefetchMonth: selection.handlePrefetchMonth,
    handleJumpToNextAvailable: selection.handleJumpToNextAvailable,
    handleSubmit,
    isPageOwner,
    horizonHasOpenSlots: selection.horizonHasOpenSlots,
  };
}
