import {
  PublicBookingApi,
  PublicBookingLinkUsedError,
  PublicBookingNotFoundError,
} from "@booking-web/api/public-booking.api";
import { getErrorStatus } from "@booking-web/api/public-booking-http";
import {
  BOOKING_MONTH_SEARCH_LIMIT,
  findNextAvailableBookingDate,
  getPublicBookingMonthWindow,
  shiftBookingMonthKey,
} from "@booking-web/booking/public-booking.format";
import { oneTimeTokenFor } from "@booking-web/booking/public-booking-one-time-link";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useEffect, useMemo } from "react";
import {
  type BookingSlotsQuery,
  type BookingSlotsResponse,
  type CreateBookingReservationInput,
  type PatchBookingReservationInput,
  type PublicGetBookingReservationResponse,
  type RescheduleBookingReservationInput,
} from "@core/types/booking.contracts";

const PUBLIC_BOOKING_PAGE_STALE_TIME_MS = 5 * 60 * 1000;
const PUBLIC_BOOKING_SLOTS_STALE_TIME_MS = 60_000;

export const publicBookingQueryKeys = {
  page: (slug: string) => ["public-booking", "page", slug] as const,
  /** Prefix covering every month and timezone of one host's slots. */
  slotsAll: (slug: string) => ["public-booking", "slots", slug] as const,
  /** Type #1 keeps the key it had before meeting types, so no id there. */
  slots: (
    slug: string,
    monthKey: string,
    timeZone: string,
    meetingTypeId?: string,
  ) =>
    [
      ...publicBookingQueryKeys.slotsAll(slug),
      monthKey,
      timeZone,
      ...(meetingTypeId ? [meetingTypeId] : []),
    ] as const,
  /** Prefix covering every token of one reservation. */
  reservationPrefix: (reservationId: string) =>
    ["public-booking", "reservation", reservationId] as const,
  reservation: (reservationId: string, token: string) =>
    [
      ...publicBookingQueryKeys.reservationPrefix(reservationId),
      token,
    ] as const,
  reservationSlotsAll: (reservationId: string) =>
    ["public-booking", "reservation-slots", reservationId] as const,
  reservationSlots: (
    reservationId: string,
    monthKey: string,
    timeZone: string,
  ) =>
    [
      ...publicBookingQueryKeys.reservationSlotsAll(reservationId),
      monthKey,
      timeZone,
    ] as const,
  ownerUpcoming: (slug: string) =>
    ["public-booking", "owner-upcoming", slug] as const,
};

// An unavailable month is unknown during a scan. Null means every month in
// range was checked and none had an open day.
export type NextAvailableDate =
  | { monthKey: string; dateKey: string }
  | null
  | undefined;

/**
 * Network errors, 5xx and 429 usually clear within a second or two (a deploy
 * swapping containers, a dropped connection), so retry those twice before a
 * guest sees an error. Any other 4xx is an answer, not a hiccup.
 */
const TRANSIENT_RETRIES = 2;
const isTransientError = (error: Error): boolean => {
  const status = getErrorStatus(error);
  return status === undefined || status >= 500 || status === 429;
};
const retryTransient = (failureCount: number, error: Error): boolean =>
  failureCount < TRANSIENT_RETRIES && isTransientError(error);
const transientRetryDelay = (attempt: number): number =>
  Math.min(500 * 2 ** attempt, 2_000);

/** A page or reservation that is gone stays gone. */
const retryUnlessNotFound = (failureCount: number, error: Error): boolean =>
  !(error instanceof PublicBookingNotFoundError) &&
  !(error instanceof PublicBookingLinkUsedError) &&
  retryTransient(failureCount, error);

/** While a host's page can't take bookings, check back on its own. */
export const PUBLIC_BOOKING_UNBOOKABLE_RECHECK_MS = 20_000;

function publicBookingPageQueryOptions(slug: string) {
  return queryOptions({
    queryKey: publicBookingQueryKeys.page(slug),
    queryFn: () => PublicBookingApi.getPage(slug),
    staleTime: PUBLIC_BOOKING_PAGE_STALE_TIME_MS,
    retry: retryUnlessNotFound,
    retryDelay: transientRetryDelay,
  });
}

export function usePublicBookingPageQuery(slug: string) {
  return useQuery({
    ...publicBookingPageQueryOptions(slug),
    enabled: Boolean(slug),
  });
}

function publicBookingReservationQueryOptions(
  reservationId: string,
  token: string,
) {
  return queryOptions({
    queryKey: publicBookingQueryKeys.reservation(reservationId, token),
    queryFn: () => PublicBookingApi.getReservation(reservationId, token),
    staleTime: PUBLIC_BOOKING_PAGE_STALE_TIME_MS,
    retry: retryUnlessNotFound,
    retryDelay: transientRetryDelay,
    enabled: Boolean(reservationId && token),
    refetchInterval: (query) =>
      awaitsMeetLink(query.state.data) &&
      query.state.dataUpdateCount < MEET_LINK_CHECKS
        ? MEET_LINK_CHECK_INTERVAL_MS
        : false,
  });
}

/**
 * Google adds the Meet link a few seconds after the event exists, so a fresh
 * confirmation checks back briefly. The invite email carries it either way.
 */
const MEET_LINK_CHECKS = 10;
const MEET_LINK_CHECK_INTERVAL_MS = 3_000;

const awaitsMeetLink = (
  reservation: PublicGetBookingReservationResponse | undefined,
): boolean =>
  reservation?.status === "confirmed" &&
  reservation.meetLink === null &&
  reservation.conference !== undefined &&
  reservation.conference !== "none";

export function usePublicBookingReservationQuery(
  reservationId: string,
  token: string,
) {
  return useQuery(publicBookingReservationQueryOptions(reservationId, token));
}

export function publicBookingReservationSlotsQueryOptions(
  reservationId: string,
  token: string,
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number,
) {
  return publicBookingMonthSlotsQueryOptions(
    publicBookingQueryKeys.reservationSlots(reservationId, monthKey, timeZone),
    monthKey,
    timeZone,
    maxHorizonDays,
    (window, signal) =>
      PublicBookingApi.getReservationSlots(
        reservationId,
        { ...window, token },
        signal,
      ),
  );
}

export function usePublicBookingReservationSlotsQuery(
  reservationId: string,
  token: string,
  monthKey: string,
  maxHorizonDays: number | undefined,
  timeZone: string,
) {
  const horizon = maxHorizonDays ?? 60;
  const window = useMemo(
    () => getPublicBookingMonthWindow(monthKey, timeZone, horizon),
    [monthKey, timeZone, horizon],
  );

  return useQuery({
    ...publicBookingReservationSlotsQueryOptions(
      reservationId,
      token,
      monthKey,
      timeZone,
      horizon,
    ),
    enabled: Boolean(reservationId && token) && window != null,
  });
}

export function publicBookingSlotsQueryOptions(
  slug: string,
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number,
  meetingTypeId?: string,
) {
  return publicBookingMonthSlotsQueryOptions(
    publicBookingQueryKeys.slots(slug, monthKey, timeZone, meetingTypeId),
    monthKey,
    timeZone,
    maxHorizonDays,
    (window, signal) =>
      PublicBookingApi.getSlots(
        slug,
        meetingTypeId ? { ...window, meetingTypeId } : window,
        signal,
      ),
  );
}

export function usePublicBookingSlotsQuery(
  slug: string,
  monthKey: string,
  maxHorizonDays: number | undefined,
  timeZone: string,
  meetingTypeId?: string,
) {
  // Start the first month in parallel with page meta. 60 is the schema max
  // and only used until `maxHorizonDays` is known; the query key is the month
  // so landing page meta does not refetch. The backend still clamps to the
  // host horizon. Adjacent prefetch waits for the real horizon.
  const horizon = maxHorizonDays ?? 60;
  const window = useMemo(
    () => getPublicBookingMonthWindow(monthKey, timeZone, horizon),
    [monthKey, timeZone, horizon],
  );

  return useQuery({
    ...publicBookingSlotsQueryOptions(
      slug,
      monthKey,
      timeZone,
      horizon,
      meetingTypeId,
    ),
    enabled: Boolean(slug) && window != null,
  });
}

export function prefetchPublicBookingMonth(
  queryClient: ReturnType<typeof useQueryClient>,
  slug: string,
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number,
  meetingTypeId?: string,
) {
  if (!slug) return;
  return prefetchPublicBookingMonthIfInWindow(
    queryClient,
    monthKey,
    timeZone,
    maxHorizonDays,
    publicBookingSlotsQueryOptions(
      slug,
      monthKey,
      timeZone,
      maxHorizonDays,
      meetingTypeId,
    ),
  );
}

export function prefetchPublicBookingReservationMonth(
  queryClient: ReturnType<typeof useQueryClient>,
  reservationId: string,
  token: string,
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number,
) {
  if (!reservationId || !token) return;
  return prefetchPublicBookingMonthIfInWindow(
    queryClient,
    monthKey,
    timeZone,
    maxHorizonDays,
    publicBookingReservationSlotsQueryOptions(
      reservationId,
      token,
      monthKey,
      timeZone,
      maxHorizonDays,
    ),
  );
}

export function usePrefetchAdjacentBookingMonths(
  slug: string,
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number | undefined,
  enabled: boolean,
  meetingTypeId?: string,
) {
  const queryClient = useQueryClient();
  const prefetchMonth = useCallback(
    (cursor: string, horizon: number) =>
      prefetchPublicBookingMonth(
        queryClient,
        slug,
        cursor,
        timeZone,
        horizon,
        meetingTypeId,
      ),
    [meetingTypeId, queryClient, slug, timeZone],
  );

  usePrefetchAdjacentPublicMonths(
    prefetchMonth,
    monthKey,
    timeZone,
    maxHorizonDays,
    enabled && Boolean(slug),
  );
}

export function usePrefetchAdjacentReservationMonths(
  reservationId: string,
  token: string,
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number | undefined,
  enabled: boolean,
) {
  const queryClient = useQueryClient();
  const prefetchMonth = useCallback(
    (cursor: string, horizon: number) =>
      prefetchPublicBookingReservationMonth(
        queryClient,
        reservationId,
        token,
        cursor,
        timeZone,
        horizon,
      ),
    [queryClient, reservationId, timeZone, token],
  );

  usePrefetchAdjacentPublicMonths(
    prefetchMonth,
    monthKey,
    timeZone,
    maxHorizonDays,
    enabled && Boolean(reservationId && token),
  );
}

/**
 * Walk forward from `monthKey` looking for the next day with open times,
 * reading fresh cached months and fetching the others as it goes.
 */
export async function resolveNextAvailableBookingDate(
  queryClient: ReturnType<typeof useQueryClient>,
  slug: string,
  monthKey: string,
  afterDateKey: string | null,
  timeZone: string,
  todayKey: string,
  maxHorizonDays: number,
  meetingTypeId?: string,
): Promise<NextAvailableDate> {
  return resolveNextAvailableMonth({
    queryClient,
    monthKey,
    afterDateKey,
    timeZone,
    todayKey,
    maxHorizonDays,
    slotsQueryKey: (cursor) =>
      publicBookingQueryKeys.slots(slug, cursor, timeZone, meetingTypeId),
    prefetchMonth: (cursor) =>
      prefetchPublicBookingMonth(
        queryClient,
        slug,
        cursor,
        timeZone,
        maxHorizonDays,
        meetingTypeId,
      ),
  });
}

export async function resolveNextAvailableReservationDate(
  queryClient: ReturnType<typeof useQueryClient>,
  reservationId: string,
  token: string,
  monthKey: string,
  afterDateKey: string | null,
  timeZone: string,
  todayKey: string,
  maxHorizonDays: number,
): Promise<NextAvailableDate> {
  return resolveNextAvailableMonth({
    queryClient,
    monthKey,
    afterDateKey,
    timeZone,
    todayKey,
    maxHorizonDays,
    slotsQueryKey: (cursor) =>
      publicBookingQueryKeys.reservationSlots(reservationId, cursor, timeZone),
    prefetchMonth: (cursor) =>
      prefetchPublicBookingReservationMonth(
        queryClient,
        reservationId,
        token,
        cursor,
        timeZone,
        maxHorizonDays,
      ),
  });
}

export function useCreatePublicBookingReservationMutation(slug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateBookingReservationInput) =>
      PublicBookingApi.createReservation(slug, input),
    // The backend resumes the existing create for the same page, slot and
    // guest. Replaying that exact request once recovers a lost gateway response.
    retry: (failureCount, error) => {
      const status = getErrorStatus(error);
      return (
        failureCount === 0 &&
        (status === 502 ||
          status === 503 ||
          status === 504 ||
          (status === undefined && error instanceof TypeError))
      );
    },
    retryDelay: transientRetryDelay,
    onSuccess: () => {
      // A one-time link is spent by this booking, so a refetch would answer
      // 410 and flash "Could not load times" before the confirmation opens.
      if (oneTimeTokenFor(slug)) return;
      void queryClient.invalidateQueries({
        queryKey: publicBookingQueryKeys.slotsAll(slug),
      });
    },
  });
}

export function usePatchPublicBookingReservationMutation(
  reservationId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: PatchBookingReservationInput) =>
      PublicBookingApi.patchReservation(reservationId, input),
    onSuccess: (data) => {
      queryClient.setQueriesData(
        {
          queryKey: publicBookingQueryKeys.reservationPrefix(reservationId),
        },
        () => data,
      );
    },
  });
}

export function useReschedulePublicBookingReservationMutation(
  reservationId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: RescheduleBookingReservationInput) =>
      PublicBookingApi.rescheduleReservation(reservationId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: publicBookingQueryKeys.reservationPrefix(reservationId),
      });
      void queryClient.invalidateQueries({
        queryKey: publicBookingQueryKeys.reservationSlotsAll(reservationId),
      });
    },
  });
}

export function isPublicBookingConflictError(error: unknown): boolean {
  return getErrorStatus(error) === 409;
}

const retryOwnerInboxUnlessUnauthorized = (
  failureCount: number,
  error: Error,
): boolean => {
  const status = getErrorStatus(error);
  if (status === 401 || status === 404) {
    return false;
  }
  return failureCount < 1;
};

export function usePublicBookingOwnerInboxQuery(slug: string) {
  return useQuery({
    queryKey: publicBookingQueryKeys.ownerUpcoming(slug),
    queryFn: () => PublicBookingApi.getOwnerUpcoming(slug),
    enabled: slug.length > 0,
    retry: retryOwnerInboxUnlessUnauthorized,
    staleTime: 30_000,
  });
}

export function useCancelPublicBookingOwnerReservationMutation(slug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (reservationId: string) =>
      PublicBookingApi.cancelOwnerReservation(slug, reservationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: publicBookingQueryKeys.ownerUpcoming(slug),
      });
      void queryClient.invalidateQueries({
        queryKey: publicBookingQueryKeys.slotsAll(slug),
      });
    },
  });
}

type BookingQueryClient = ReturnType<typeof useQueryClient>;

/**
 * Warm the months either side of `monthKey`. The caller owns which slots
 * endpoint that means, and hands in a `prefetchMonth` stable across renders
 * so this effect re-runs on a real change rather than on a fresh callback
 * identity every render.
 */
function usePrefetchAdjacentPublicMonths(
  prefetchMonth: (monthKey: string, maxHorizonDays: number) => unknown,
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number | undefined,
  enabled: boolean,
) {
  const previousMonthKey = shiftBookingMonthKey(monthKey, -1, timeZone);
  const nextMonthKey = shiftBookingMonthKey(monthKey, 1, timeZone);

  useEffect(() => {
    if (!enabled || maxHorizonDays == null) {
      return;
    }
    // Both prefetchers no-op on a missing slug, id, or token, so the caller's
    // `enabled` guard is the only one needed here.
    void prefetchMonth(previousMonthKey, maxHorizonDays);
    void prefetchMonth(nextMonthKey, maxHorizonDays);
  }, [enabled, maxHorizonDays, nextMonthKey, prefetchMonth, previousMonthKey]);
}

function publicBookingMonthSlotsQueryOptions(
  queryKey: readonly unknown[],
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number,
  fetchSlots: (
    window: BookingSlotsQuery,
    signal: AbortSignal,
  ) => Promise<BookingSlotsResponse> | BookingSlotsResponse,
) {
  return queryOptions({
    queryKey,
    queryFn: ({ signal }) => {
      const window = getPublicBookingMonthWindow(
        monthKey,
        timeZone,
        maxHorizonDays,
      );
      if (!window) {
        return { slots: [], bookable: true as const };
      }
      return fetchSlots(window, signal);
    },
    staleTime: (query) =>
      query.state.data?.bookable ? PUBLIC_BOOKING_SLOTS_STALE_TIME_MS : 0,
    refetchInterval: (query) =>
      query.state.data?.bookable === false
        ? PUBLIC_BOOKING_UNBOOKABLE_RECHECK_MS
        : false,
    retry: retryTransient,
    retryDelay: transientRetryDelay,
  });
}

function prefetchPublicBookingMonthIfInWindow(
  queryClient: BookingQueryClient,
  monthKey: string,
  timeZone: string,
  maxHorizonDays: number,
  options: ReturnType<typeof publicBookingMonthSlotsQueryOptions>,
) {
  const window = getPublicBookingMonthWindow(
    monthKey,
    timeZone,
    maxHorizonDays,
  );
  if (!window) return;
  return queryClient.prefetchQuery(options);
}

async function resolveNextAvailableMonth(params: {
  queryClient: BookingQueryClient;
  monthKey: string;
  afterDateKey: string | null;
  timeZone: string;
  todayKey: string;
  maxHorizonDays: number;
  slotsQueryKey: (monthKey: string) => readonly unknown[];
  prefetchMonth: (monthKey: string) => unknown;
}): Promise<NextAvailableDate> {
  const slotsByMonth = new Map<
    string,
    BookingSlotsResponse["slots"] | undefined
  >();
  let cursor = params.monthKey;
  for (let offset = 0; offset < BOOKING_MONTH_SEARCH_LIMIT; offset += 1) {
    const cached = params.queryClient.getQueryState<BookingSlotsResponse>(
      params.slotsQueryKey(cursor),
    );
    if (
      cached?.data?.bookable &&
      !cached.isInvalidated &&
      Date.now() - cached.dataUpdatedAt < PUBLIC_BOOKING_SLOTS_STALE_TIME_MS
    ) {
      slotsByMonth.set(cursor, cached.data.slots);
    }
    cursor = shiftBookingMonthKey(cursor, 1, params.timeZone);
  }

  for (let attempt = 0; attempt < BOOKING_MONTH_SEARCH_LIMIT; attempt += 1) {
    const next = findNextAvailableBookingDate(
      params.monthKey,
      params.afterDateKey,
      slotsByMonth,
      params.timeZone,
      params.todayKey,
      params.maxHorizonDays,
    );
    if (!next) {
      return null;
    }
    if (next.dateKey) {
      return { monthKey: next.monthKey, dateKey: next.dateKey };
    }
    await params.prefetchMonth(next.monthKey);
    const fetched = params.queryClient.getQueryState<BookingSlotsResponse>(
      params.slotsQueryKey(next.monthKey),
    );
    if (fetched?.status !== "success" || !fetched.data?.bookable) {
      return undefined;
    }
    slotsByMonth.set(next.monthKey, fetched.data.slots);
  }
  return null;
}
