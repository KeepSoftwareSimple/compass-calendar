import { PublicBookingNotFoundError } from "@booking-web/api/public-booking.api";
import { getErrorStatus } from "@booking-web/api/public-booking-http";
import { formatBookingDateKey } from "@booking-web/booking/public-booking.format";
import {
  isPublicBookingConflictError,
  prefetchPublicBookingReservationMonth,
  resolveNextAvailableReservationDate,
  usePrefetchAdjacentReservationMonths,
  usePublicBookingPageQuery,
  usePublicBookingReservationQuery,
  usePublicBookingReservationSlotsQuery,
  useReschedulePublicBookingReservationMutation,
} from "@booking-web/booking/public-booking.query";
import { PUBLIC_BOOKING_SLOT_CONFLICT } from "@booking-web/booking/public-booking.view";
import {
  type PublicBookingRescheduleSearch,
  publicCancelUrlForReservation,
  publicRescheduleUrlForReservation,
} from "@booking-web/booking/public-booking-search";
import {
  usePublicBookingSelectionKeys,
  usePublicBookingSlotSelection,
} from "@booking-web/booking/use-public-booking-slot-selection";
import { ROOT_ROUTES } from "@booking-web/common/constants/routes";
import { useBookingShortcut } from "@booking-web/shortcuts/useBookingShortcut";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { RescheduleBookingReservationInputSchema } from "@core/types/booking.contracts";
import { track } from "@web/auth/posthog/track";

/**
 * The guest reschedule flow. The shared slot picker lives in
 * `usePublicBookingSlotSelection`; what stays here is the token-guarded
 * reservation lookup and confirming the new time.
 */
export function usePublicBookingRescheduleFlow() {
  const { reservationId } = useParams({
    from: ROOT_ROUTES.BOOK_RESCHEDULE,
  });
  const search: PublicBookingRescheduleSearch = useSearch({
    from: ROOT_ROUTES.BOOK_RESCHEDULE,
  });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const token = search.token ?? "";
  const canLoad = Boolean(reservationId && token);

  const reservationQuery = usePublicBookingReservationQuery(
    canLoad ? reservationId : "",
    canLoad ? token : "",
  );
  const bookingSlug =
    reservationQuery.data?.status === "confirmed"
      ? (reservationQuery.data.bookingSlug ?? "")
      : "";
  const pageQuery = usePublicBookingPageQuery(bookingSlug);

  const keys = usePublicBookingSelectionKeys(search);
  const { guestTimeZone, selectedSlotStart } = keys;
  const meetingDateKey =
    reservationQuery.data?.status === "confirmed"
      ? formatBookingDateKey(
          reservationQuery.data.slotStart,
          keys.guestTimeZone,
        )
      : null;
  const monthKey =
    search.month ??
    keys.slotDateKey?.slice(0, 7) ??
    meetingDateKey?.slice(0, 7) ??
    keys.monthKey;
  const selectionKeys = { ...keys, monthKey };

  const slotsQuery = usePublicBookingReservationSlotsQuery(
    canLoad && reservationQuery.data?.status === "confirmed"
      ? reservationId
      : "",
    token,
    monthKey,
    pageQuery.data?.maxHorizonDays,
    guestTimeZone,
  );
  const rescheduleReservation =
    useReschedulePublicBookingReservationMutation(reservationId);

  const submitInFlightRef = useRef(false);

  const [reason, setReason] = useState("");

  const selection = usePublicBookingSlotSelection({
    search,
    keys: selectionKeys,
    preferredDateKey: search.date ? null : meetingDateKey,
    slotsQuery,
    // Every month walk here is token-authenticated, so no token means no walk.
    horizonDays: token ? (pageQuery.data?.maxHorizonDays ?? null) : null,
    horizonScanKey: monthKey,
    prefetchMonth: (nextMonthKey, maxHorizonDays) => {
      void prefetchPublicBookingReservationMonth(
        queryClient,
        reservationId,
        token,
        nextMonthKey,
        guestTimeZone,
        maxHorizonDays,
      );
    },
    resolveNextAvailableDate: (afterDateKey, todayKey, maxHorizonDays) =>
      resolveNextAvailableReservationDate(
        queryClient,
        reservationId,
        token,
        monthKey,
        afterDateKey,
        guestTimeZone,
        todayKey,
        maxHorizonDays,
      ),
  });
  const { setAlertMessage, updateSearch } = selection;

  usePrefetchAdjacentReservationMonths(
    reservationId,
    token,
    monthKey,
    guestTimeZone,
    pageQuery.data?.maxHorizonDays,
    canLoad &&
      pageQuery.isSuccess &&
      pageQuery.data.enabled &&
      slotsQuery.isSuccess,
  );

  useBookingShortcut(
    "Escape",
    (event) => {
      if (submitInFlightRef.current || !reservationId) {
        return;
      }
      if (selectedSlotStart) {
        event.preventDefault();
        selection.clearSelectedSlot();
        return;
      }
      event.preventDefault();
      void navigate({
        to: ROOT_ROUTES.BOOK_CONFIRMED,
        params: { reservationId },
        search: token ? { token } : undefined,
      });
    },
    {
      enabled: canLoad && !rescheduleReservation.isPending,
      ignoreInputs: false,
    },
  );

  const handleConfirm = async () => {
    if (
      !selectedSlotStart ||
      slotsQuery.isError ||
      !token ||
      !pageQuery.data ||
      submitInFlightRef.current
    ) {
      return;
    }

    submitInFlightRef.current = true;
    setAlertMessage(null);
    // A moved meeting keeps its own length, whichever meeting type it was.
    const durationMinutes =
      reservationQuery.data?.status === "confirmed"
        ? reservationQuery.data.durationMinutes
        : pageQuery.data.durationMinutes;

    try {
      await rescheduleReservation.mutateAsync(
        RescheduleBookingReservationInputSchema.parse({
          token,
          slotStart: selectedSlotStart,
          guestTimeZone,
          durationMinutes,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      );
      track("booking_reservation_rescheduled", {
        duration_minutes: durationMinutes,
      });
      await navigate({
        to: ROOT_ROUTES.BOOK_CONFIRMED,
        params: { reservationId },
        search: { token },
        state: {
          cancelUrl: publicCancelUrlForReservation(
            reservationId,
            token,
            window.location.origin,
          ),
          rescheduleUrl: publicRescheduleUrlForReservation(
            reservationId,
            token,
            window.location.origin,
          ),
        } as never,
      });
    } catch (error) {
      if (isPublicBookingConflictError(error)) {
        setAlertMessage(PUBLIC_BOOKING_SLOT_CONFLICT);
        updateSearch({ slot: undefined });
        await slotsQuery.refetch();
        return;
      }
      if (
        error instanceof PublicBookingNotFoundError ||
        getErrorStatus(error) === 404
      ) {
        setAlertMessage("This meeting is no longer available.");
        await reservationQuery.refetch();
        return;
      }
      setAlertMessage("Could not reschedule this meeting. Please try again.");
    } finally {
      submitInFlightRef.current = false;
    }
  };

  return {
    canLoad,
    token,
    reason,
    setReason,
    reservationQuery,
    pageQuery,
    slotsQuery,
    rescheduleReservation,
    guestTimeZone,
    monthKey,
    selectedSlotStart,
    selectedDateKey: selection.selectedDateKey,
    alertMessage: selection.alertMessage,
    slotsPending: selection.slotsPending,
    slotsError: selection.slotsError,
    slotsFetching: selection.slotsFetching,
    alertRef: selection.alertRef,
    pickerHeadingRef: selection.pickerHeadingRef,
    handleSelectSlot: selection.handleSelectSlot,
    handleSelectDay: selection.handleSelectDay,
    handleMonthChange: selection.handleMonthChange,
    handleTimeZoneChange: selection.handleTimeZoneChange,
    handlePrefetchMonth: selection.handlePrefetchMonth,
    handleJumpToNextAvailable: selection.handleJumpToNextAvailable,
    handleConfirm,
    clearSelectedSlot: selection.clearSelectedSlot,
    meetingDateKey,
  };
}
