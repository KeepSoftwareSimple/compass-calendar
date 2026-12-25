import {
  formatBookingDateKey,
  formatBookingMonthKey,
  listBookingAvailableDateKeysInMonth,
} from "@booking-web/booking/public-booking.format";
import { type NextAvailableDate } from "@booking-web/booking/public-booking.query";
import { type PublicBookingSearch } from "@booking-web/booking/public-booking-search";
import { resolvePublicBookingSelectionKeys } from "@booking-web/booking/public-booking-selection-keys";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { type BookingSlotsResponse } from "@core/types/booking.contracts";
import dayjs from "@core/util/date/dayjs";
import { getBrowserTimeZone } from "@web/timezone/browser-timezone";

/**
 * The month, day, slot, and timezone the guest is looking at, derived from the
 * URL. Call this before the slots query: the query key is built from `monthKey`
 * and `guestTimeZone`.
 */
export function usePublicBookingSelectionKeys(search: PublicBookingSearch) {
  const browserTimeZone = useMemo(getBrowserTimeZone, []);
  return resolvePublicBookingSelectionKeys(search, browserTimeZone);
}

export type PublicBookingSelectionKeys = ReturnType<
  typeof usePublicBookingSelectionKeys
>;

/** The parts of a slots query this hook reads, so it stays query-library agnostic. */
interface PublicBookingSlotsQueryState {
  data: BookingSlotsResponse | undefined;
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
}

interface PublicBookingSlotSelectionParams {
  search: PublicBookingSearch;
  keys: PublicBookingSelectionKeys;
  slotsQuery: PublicBookingSlotsQueryState;
  /**
   * Booking horizon in days, or null until everything a month walk needs has
   * loaded (page meta, plus the guest token when rescheduling).
   */
  horizonDays: number | null;
  /** Guest vs owner copy when the whole horizon has no open times. */
  resolveHorizonEmptyMessage?: (horizonDays: number) => string | null;
  /**
   * When the URL has no `?date=`, open this day in the month grid (for example
   * the guest's current meeting day on reschedule).
   */
  preferredDateKey?: string | null;
  /** True while another step owns focus, so the picker heading must not take it. */
  pickerFocusSuspended?: boolean;
  /** Bumps when month or meeting type changes so horizon scans restart. */
  horizonScanKey: string;
  prefetchMonth: (monthKey: string, maxHorizonDays: number) => void;
  resolveNextAvailableDate: (
    afterDateKey: string | null,
    todayKey: string,
    maxHorizonDays: number,
  ) => Promise<NextAvailableDate>;
}

/**
 * Everything the guest slot picker needs, shared by the booking and reschedule
 * flows. The URL is the source of truth for the selection (month, day, slot,
 * timezone): Back returns to the previous step instead of leaving the site,
 * refresh keeps the selection, and the link is shareable.
 *
 * Each flow keeps only what is genuinely its own: the details step and its
 * conflict handling for booking, the reservation lookup for reschedule.
 */
export function usePublicBookingSlotSelection({
  search,
  keys,
  slotsQuery,
  horizonDays,
  preferredDateKey = null,
  pickerFocusSuspended = false,
  horizonScanKey,
  prefetchMonth,
  resolveNextAvailableDate,
  resolveHorizonEmptyMessage,
}: PublicBookingSlotSelectionParams) {
  const navigate = useNavigate();
  const { guestTimeZone, monthKey, selectedSlotStart, slotDateKey } = keys;

  const [actionAlert, setAlertMessage] = useState<string | null>(null);
  const [horizonHasOpenSlots, setHorizonHasOpenSlots] = useState<
    boolean | null
  >(null);
  const alertMessage =
    actionAlert ??
    (!slotsQuery.isError &&
    slotsQuery.data?.bookable &&
    horizonHasOpenSlots === false &&
    horizonDays != null
      ? (resolveHorizonEmptyMessage?.(horizonDays) ??
        `No open times in the next ${horizonDays} days. Check back later.`)
      : null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const pickerHeadingRef = useRef<HTMLHeadingElement>(null);
  const pendingPickerFocusRef = useRef(false);
  const pendingTimeZoneDayRef = useRef<{
    timeZone: string;
    dateKey: string;
  } | null>(null);

  useEffect(() => {
    if (alertMessage) {
      alertRef.current?.focus();
    }
  }, [alertMessage]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: jump remounts the picker heading
  useEffect(() => {
    if (pickerFocusSuspended) {
      return;
    }
    if (pendingPickerFocusRef.current) {
      pendingPickerFocusRef.current = false;
      pickerHeadingRef.current?.focus();
    }
  }, [monthKey, search.date, pickerFocusSuspended]);

  const todayKey = formatBookingDateKey(dayjs(), guestTimeZone);
  const availableDateKeys = useMemo(
    () =>
      !slotsQuery.isError && slotsQuery.data?.bookable
        ? listBookingAvailableDateKeysInMonth(
            slotsQuery.data.slots,
            monthKey,
            guestTimeZone,
            todayKey,
          )
        : [],
    [guestTimeZone, monthKey, slotsQuery.data, slotsQuery.isError, todayKey],
  );

  // The guest's explicit day pick wins while it is in the month in view (even
  // when it has no open times); otherwise the picked slot's day, otherwise the
  // first day with open times.
  const selectedDateKey =
    (search.date?.startsWith(monthKey) ? search.date : null) ??
    (slotDateKey?.startsWith(monthKey) ? slotDateKey : null) ??
    (preferredDateKey?.startsWith(monthKey) ? preferredDateKey : null) ??
    availableDateKeys[0] ??
    null;

  const slotsError = slotsQuery.isError;
  const slotsHasData = Boolean(slotsQuery.data) && !slotsError;
  const slotsFetching =
    !slotsHasData && (slotsQuery.isPending || slotsQuery.isFetching);
  const slotsPending = slotsFetching && !slotsError;

  // A timezone change keeps the explicitly picked civil day while the new
  // month loads. If that day has no times in the new zone, fall back to the
  // first available day. A normal day pick (or a shared URL) keeps its
  // existing behavior even if it has no times.
  useEffect(() => {
    const pending = pendingTimeZoneDayRef.current;
    if (!pending || pending.timeZone !== guestTimeZone) {
      return;
    }
    if (search.date !== pending.dateKey || selectedSlotStart) {
      pendingTimeZoneDayRef.current = null;
      return;
    }
    if (!slotsQuery.data || slotsQuery.isFetching || slotsQuery.isError) {
      return;
    }
    pendingTimeZoneDayRef.current = null;
    if (availableDateKeys.includes(pending.dateKey)) {
      return;
    }
    void navigate({
      to: ".",
      search: (previous: PublicBookingSearch) =>
        previous.tz === pending.timeZone &&
        previous.date === pending.dateKey &&
        !previous.slot
          ? { ...previous, date: availableDateKeys[0] }
          : previous,
      replace: true,
    });
  }, [
    availableDateKeys,
    guestTimeZone,
    navigate,
    search.date,
    selectedSlotStart,
    slotsQuery.data,
    slotsQuery.isError,
    slotsQuery.isFetching,
  ]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when month or type changes
  useEffect(() => {
    setHorizonHasOpenSlots(null);
  }, [horizonScanKey]);

  useEffect(() => {
    if (horizonDays == null || slotsPending || slotsError || !slotsQuery.data) {
      return;
    }
    if (!slotsQuery.data.bookable) {
      setHorizonHasOpenSlots(null);
      return;
    }
    if (slotsQuery.data.slots.length > 0) {
      setHorizonHasOpenSlots(true);
      return;
    }

    let cancelled = false;
    void (async () => {
      const next = await resolveNextAvailableDate(null, todayKey, horizonDays);
      if (cancelled) {
        return;
      }
      setHorizonHasOpenSlots(next === undefined ? null : next !== null);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    horizonDays,
    resolveNextAvailableDate,
    slotsError,
    slotsPending,
    slotsQuery.data,
    todayKey,
  ]);

  const updateSearch = (
    patch: Partial<PublicBookingSearch>,
    { push = false }: { push?: boolean } = {},
  ) => {
    void navigate({
      to: ".",
      // The spread keeps params this hook does not own, such as the guest
      // `?token=` on the reschedule route.
      search: (previous: PublicBookingSearch) => ({ ...previous, ...patch }),
      replace: !push,
    });
  };

  /** Move focus to the picker heading once the picker next renders. */
  const requestPickerFocus = () => {
    pendingPickerFocusRef.current = true;
  };

  const clearSelectedSlot = () => {
    if (!selectedSlotStart) {
      return;
    }
    setAlertMessage(null);
    updateSearch({ slot: undefined });
  };

  const handleSelectSlot = (slotStart: string) => {
    pendingTimeZoneDayRef.current = null;
    setAlertMessage(null);
    // Push, not replace: Back from the next step returns to the picker.
    updateSearch(
      {
        slot: slotStart,
        date: formatBookingDateKey(slotStart, guestTimeZone),
      },
      { push: true },
    );
  };

  const handleSelectDay = (dateKey: string) => {
    pendingTimeZoneDayRef.current = null;
    updateSearch({
      date: dateKey,
      slot: slotDateKey !== dateKey ? undefined : search.slot,
    });
  };

  const handleMonthChange = (nextMonthKey: string) => {
    pendingTimeZoneDayRef.current = null;
    setAlertMessage(null);
    updateSearch({
      month: nextMonthKey,
      date: undefined,
      slot: undefined,
    });
  };

  const handleTimeZoneChange = (nextTimeZone: string) => {
    if (nextTimeZone === guestTimeZone) {
      return;
    }
    pendingTimeZoneDayRef.current = null;
    if (selectedSlotStart) {
      // Keep the slot; its day and month re-derive in the new zone.
      updateSearch({
        tz: nextTimeZone,
        month: undefined,
        date: undefined,
      });
      return;
    }
    const now = dayjs();
    const currentMonthInOldZone = formatBookingMonthKey(now, guestTimeZone);
    // Keep a day the guest actually picked, as a calendar date (not an
    // instant). Never keep a day that is already past in the new zone.
    const dateToKeep =
      search.date?.startsWith(monthKey) &&
      search.date >= formatBookingDateKey(now, nextTimeZone)
        ? search.date
        : undefined;
    if (dateToKeep) {
      pendingTimeZoneDayRef.current = {
        dateKey: dateToKeep,
        timeZone: nextTimeZone,
      };
    }
    updateSearch({
      tz: nextTimeZone,
      date: dateToKeep,
      // A retained day owns its month, even at a timezone/month boundary.
      // Otherwise re-snap to "this month", or keep an explicitly browsed one.
      month:
        dateToKeep?.slice(0, 7) ??
        (monthKey === currentMonthInOldZone ? undefined : search.month),
    });
  };

  const handlePrefetchMonth = (nextMonthKey: string) => {
    if (horizonDays == null) {
      return;
    }
    prefetchMonth(nextMonthKey, horizonDays);
  };

  const handleJumpToNextAvailable = async () => {
    if (horizonDays == null) {
      return;
    }
    const next = await resolveNextAvailableDate(
      selectedDateKey,
      todayKey,
      horizonDays,
    );
    if (next) {
      requestPickerFocus();
      setAlertMessage(null);
      updateSearch({
        month: next.monthKey,
        date: next.dateKey,
        slot: undefined,
      });
      return;
    }
    if (next === undefined) {
      setAlertMessage("Could not check upcoming times. Try again.");
      return;
    }
    setAlertMessage(null);
    setHorizonHasOpenSlots(false);
  };

  return {
    guestTimeZone,
    monthKey,
    selectedSlotStart,
    selectedDateKey,
    todayKey,
    alertMessage,
    setAlertMessage,
    alertRef,
    pickerHeadingRef,
    slotsPending,
    slotsError,
    slotsFetching,
    updateSearch,
    requestPickerFocus,
    clearSelectedSlot,
    handleSelectSlot,
    handleSelectDay,
    handleMonthChange,
    handleTimeZoneChange,
    handlePrefetchMonth,
    handleJumpToNextAvailable,
    horizonHasOpenSlots,
  };
}
