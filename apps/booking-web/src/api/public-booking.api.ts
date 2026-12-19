import {
  getErrorStatus,
  publicBookingHttp,
} from "@booking-web/api/public-booking-http";
import { oneTimeTokenFor } from "@booking-web/booking/public-booking-one-time-link";
import {
  type BookingReservationSlotsQuery,
  BookingReservationSlotsQuerySchema,
  type BookingSlotsQuery,
  BookingSlotsQuerySchema,
  type BookingSlotsResponse,
  BookingSlotsResponseSchema,
  type CancelBookingReservationInput,
  CancelBookingReservationInputSchema,
  type CreateBookingReservationInput,
  CreateBookingReservationInputSchema,
  type CreateBookingReservationResponse,
  CreateBookingReservationResponseSchema,
  type HostUpcomingBookingReservationsResponse,
  HostUpcomingBookingReservationsResponseSchema,
  MeetCheckoutInputSchema,
  MeetCheckoutResponseSchema,
  MeetCheckoutStatusSchema,
  type MeetPaymentPrice,
  type PatchBookingReservationInput,
  PatchBookingReservationInputSchema,
  type PublicGetBookingPageResponse,
  PublicGetBookingPageResponseSchema,
  type PublicGetBookingReservationResponse,
  PublicGetBookingReservationResponseSchema,
  type RescheduleBookingReservationInput,
  RescheduleBookingReservationInputSchema,
  type RescheduleBookingReservationResponse,
  RescheduleBookingReservationResponseSchema,
} from "@core/types/booking.contracts";

export class PublicBookingNotFoundError extends Error {
  constructor() {
    super("Meeting page not found");
    this.name = "PublicBookingNotFoundError";
  }
}

export class PublicBookingLinkUsedError extends Error {
  constructor() {
    super("One-time link already used");
    this.name = "PublicBookingLinkUsedError";
  }
}

async function rejectNotFound<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    const status = getErrorStatus(error);
    if (status === 404) {
      throw new PublicBookingNotFoundError();
    }
    if (status === 410) {
      throw new PublicBookingLinkUsedError();
    }
    throw error;
  }
}

const withOneTimeToken = (slug: string, params: URLSearchParams) => {
  const token = oneTimeTokenFor(slug);
  if (token) {
    params.set("oneTimeToken", token);
  }
  return params;
};

const pagePath = (slug: string): string => {
  const params = withOneTimeToken(slug, new URLSearchParams()).toString();
  const query = params ? `?${params}` : "";
  return `/booking/pages/${encodeURIComponent(slug)}${query}`;
};

const slotsPath = (slug: string, query: BookingSlotsQuery): string => {
  const parsed = BookingSlotsQuerySchema.parse(query);
  const params = new URLSearchParams({
    start: parsed.start,
    end: parsed.end,
    timeZone: parsed.timeZone,
  });
  if (parsed.meetingTypeId) {
    params.set("meetingTypeId", parsed.meetingTypeId);
  }
  withOneTimeToken(slug, params);
  return `/booking/pages/${encodeURIComponent(slug)}/slots?${params.toString()}`;
};

const PublicBookingApi = {
  async getPage(slug: string): Promise<PublicGetBookingPageResponse> {
    const data = await rejectNotFound(
      publicBookingHttp.get<unknown>(pagePath(slug)),
    );
    return PublicGetBookingPageResponseSchema.parse(data);
  },

  async getSlots(
    slug: string,
    query: BookingSlotsQuery,
    signal?: AbortSignal,
  ): Promise<BookingSlotsResponse> {
    const data = await publicBookingHttp.get<unknown>(
      slotsPath(slug, query),
      signal,
    );
    return BookingSlotsResponseSchema.parse(data);
  },

  /** Start the page meta request early; the next `getPage` takes it. */
  prefetchPage(slug: string): void {
    publicBookingHttp.prefetch(pagePath(slug));
  },

  /** Start a slots request early; the next `getSlots` with this query takes it. */
  prefetchSlots(slug: string, query: BookingSlotsQuery): void {
    publicBookingHttp.prefetch(slotsPath(slug, query));
  },

  async getOwnerUpcoming(
    slug: string,
  ): Promise<HostUpcomingBookingReservationsResponse> {
    const data = await publicBookingHttp.get<unknown>(
      `/booking/pages/${encodeURIComponent(slug)}/owner/upcoming`,
    );
    return HostUpcomingBookingReservationsResponseSchema.parse(data);
  },

  async cancelOwnerReservation(
    slug: string,
    reservationId: string,
  ): Promise<void> {
    await publicBookingHttp.post(
      `/booking/pages/${encodeURIComponent(slug)}/owner/reservations/${encodeURIComponent(reservationId)}/cancel`,
    );
  },

  async createReservation(
    slug: string,
    input: CreateBookingReservationInput,
  ): Promise<CreateBookingReservationResponse> {
    const oneTimeToken = oneTimeTokenFor(slug);
    const parsed = CreateBookingReservationInputSchema.parse(
      oneTimeToken ? { ...input, oneTimeToken } : input,
    );
    const data = await publicBookingHttp.post<unknown>(
      `/booking/pages/${encodeURIComponent(slug)}/reservations`,
      parsed,
    );
    return CreateBookingReservationResponseSchema.parse(data);
  },

  async beginCheckout(
    slug: string,
    input: CreateBookingReservationInput,
    token: string,
    expectedPrice: MeetPaymentPrice,
  ) {
    const oneTimeToken = oneTimeTokenFor(slug);
    const body = MeetCheckoutInputSchema.parse({
      ...input,
      oneTimeToken,
      token,
      expectedPrice,
    });
    const result = MeetCheckoutResponseSchema.parse(
      await publicBookingHttp.post<unknown>(
        `/booking/pages/${encodeURIComponent(slug)}/payment`,
        body,
      ),
    );
    const url = new URL(result.checkoutUrl);
    if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") {
      throw new Error("Invalid Stripe Checkout URL");
    }
    return url.href;
  },

  async getPaymentStatus(token: string) {
    return MeetCheckoutStatusSchema.parse(
      await publicBookingHttp.post<unknown>("/booking/payment-status", {
        token,
      }),
    );
  },

  async cancelUnpaidCheckout(token: string) {
    return MeetCheckoutStatusSchema.parse(
      await publicBookingHttp.post<unknown>("/booking/payment-cancel", {
        token,
      }),
    );
  },

  async getReservation(
    reservationId: string,
    token: string,
  ): Promise<PublicGetBookingReservationResponse> {
    const params = new URLSearchParams({ token });
    const data = await rejectNotFound(
      publicBookingHttp.get<unknown>(
        `/booking/reservations/${encodeURIComponent(reservationId)}?${params.toString()}`,
      ),
    );
    return PublicGetBookingReservationResponseSchema.parse(data);
  },

  async patchReservation(
    reservationId: string,
    input: PatchBookingReservationInput,
  ): Promise<PublicGetBookingReservationResponse> {
    const parsed = PatchBookingReservationInputSchema.parse(input);
    const data = await rejectNotFound(
      publicBookingHttp.patch<unknown>(
        `/booking/reservations/${encodeURIComponent(reservationId)}`,
        parsed,
      ),
    );
    return PublicGetBookingReservationResponseSchema.parse(data);
  },

  async cancelReservation(
    reservationId: string,
    input: CancelBookingReservationInput,
  ): Promise<void> {
    const parsed = CancelBookingReservationInputSchema.parse(input);
    await publicBookingHttp.post(
      `/booking/reservations/${encodeURIComponent(reservationId)}/cancel`,
      parsed,
    );
  },

  async getReservationSlots(
    reservationId: string,
    query: BookingReservationSlotsQuery,
    signal?: AbortSignal,
  ): Promise<BookingSlotsResponse> {
    const parsed = BookingReservationSlotsQuerySchema.parse(query);
    const params = new URLSearchParams({
      token: parsed.token,
      start: parsed.start,
      end: parsed.end,
      timeZone: parsed.timeZone,
    });
    const data = await rejectNotFound(
      publicBookingHttp.get<unknown>(
        `/booking/reservations/${encodeURIComponent(reservationId)}/slots?${params.toString()}`,
        signal,
      ),
    );
    return BookingSlotsResponseSchema.parse(data);
  },

  async rescheduleReservation(
    reservationId: string,
    input: RescheduleBookingReservationInput,
  ): Promise<RescheduleBookingReservationResponse> {
    const parsed = RescheduleBookingReservationInputSchema.parse(input);
    const data = await rejectNotFound(
      publicBookingHttp.post<unknown>(
        `/booking/reservations/${encodeURIComponent(reservationId)}/reschedule`,
        parsed,
      ),
    );
    return RescheduleBookingReservationResponseSchema.parse(data);
  },
};

export { PublicBookingApi };
