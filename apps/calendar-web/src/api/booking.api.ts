import {
  AdminGetBookingPageResponseSchema,
  type AdminGetBookingPageResult,
  AdminGetBookingPageSetupResponseSchema,
  type AdminPutBookingPageInput,
  BookingAddressAvailabilityResponseSchema,
  type BookingGuestRsvpClaimResponse,
  BookingGuestRsvpClaimResponseSchema,
  type BookingNewMeetingsClaimResponse,
  BookingNewMeetingsClaimResponseSchema,
  type BookingPageStatusResponse,
  BookingPageStatusResponseSchema,
  type CancelBookingReservationInput,
  type CreateBookingOneTimeLinkInput,
  type CreateBookingOneTimeLinkResponse,
  CreateBookingOneTimeLinkResponseSchema,
  isSavedBookingPage,
  MeetHostOnboardingResponseSchema,
  MeetHostPaymentsStatusSchema,
  MeetPaymentTrialStatusSchema,
} from "@core/types/booking.contracts";
import {
  type BookingBranding,
  BookingBrandingSchema,
  type PutBookingBrandingInput,
} from "@core/types/booking-branding.contracts";
import {
  type CalendlyImportResult,
  CalendlyImportResultSchema,
} from "@core/types/calendly-import.contracts";
import { BaseApi } from "@web/api/base/base.api";

const parseBookingPage = (data: unknown): AdminGetBookingPageResult =>
  isSavedBookingPage(data)
    ? AdminGetBookingPageResponseSchema.parse(data)
    : AdminGetBookingPageSetupResponseSchema.parse(data);

const BookingApi = {
  async checkAddressAvailability(
    slug: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    const response = await BaseApi.post<unknown>(
      "/booking/address-availability",
      { slug },
      { signal, skipSessionRecovery: true },
    );
    return BookingAddressAvailabilityResponseSchema.parse(response.data)
      .available;
  },

  async getPaymentsStatus() {
    const response = await BaseApi.get<unknown>("/booking/page/payments");
    return MeetHostPaymentsStatusSchema.parse(response.data);
  },

  async getPaymentTrial() {
    const response = await BaseApi.get<unknown>("/booking/page/payment-trial");
    return MeetPaymentTrialStatusSchema.parse(response.data);
  },

  async startPaymentTrial() {
    const response = await BaseApi.post<unknown>("/booking/page/payment-trial");
    return MeetPaymentTrialStatusSchema.parse(response.data);
  },

  async startPaymentsOnboarding(): Promise<string> {
    const response = await BaseApi.post<unknown>("/booking/page/payments");
    const { url } = MeetHostOnboardingResponseSchema.parse(response.data);
    const target = new URL(url);
    if (
      target.protocol !== "https:" ||
      target.hostname !== "connect.stripe.com"
    ) {
      throw new Error("Invalid Stripe onboarding URL");
    }
    return target.href;
  },

  async getPage(): Promise<AdminGetBookingPageResult> {
    const response = await BaseApi.get<unknown>(`/booking/page`);
    return parseBookingPage(response.data);
  },

  async getPageStatus(): Promise<BookingPageStatusResponse> {
    const response = await BaseApi.get<unknown>(`/booking/page/status`);
    return BookingPageStatusResponseSchema.parse(response.data);
  },

  async putPage(
    input: AdminPutBookingPageInput,
  ): Promise<AdminGetBookingPageResult> {
    const response = await BaseApi.put<unknown>(`/booking/page`, input);
    return parseBookingPage(response.data);
  },

  async getBranding(): Promise<BookingBranding> {
    const response = await BaseApi.get<unknown>(`/booking/page/branding`);
    return BookingBrandingSchema.parse(response.data);
  },

  async putBranding(input: PutBookingBrandingInput): Promise<BookingBranding> {
    const response = await BaseApi.put<unknown>(
      `/booking/page/branding`,
      input,
    );
    return BookingBrandingSchema.parse(response.data);
  },

  /** A link that books once; with `windows`, only inside those times. */
  async createOneTimeLink(
    input: CreateBookingOneTimeLinkInput = {},
  ): Promise<CreateBookingOneTimeLinkResponse> {
    const response = await BaseApi.post<unknown>(
      `/booking/page/one-time-links`,
      input,
    );
    return CreateBookingOneTimeLinkResponseSchema.parse(response.data);
  },

  /** Reads the host's Calendly setup with their token. Nothing is saved. */
  async importCalendly(token: string): Promise<CalendlyImportResult> {
    const response = await BaseApi.post<unknown>(
      `/booking/page/import/calendly`,
      { token },
    );
    return CalendlyImportResultSchema.parse(response.data);
  },

  async importCalendlyLink(link: string): Promise<CalendlyImportResult> {
    const response = await BaseApi.post<unknown>(
      `/booking/import/calendly-link`,
      { link },
    );
    return CalendlyImportResultSchema.parse(response.data);
  },

  async claimNewMeetings(): Promise<BookingNewMeetingsClaimResponse> {
    const response = await BaseApi.post<unknown>(
      `/booking/page/new-meetings/claim`,
    );
    return BookingNewMeetingsClaimResponseSchema.parse(response.data);
  },

  async claimGuestRsvpReplies(): Promise<BookingGuestRsvpClaimResponse> {
    const response = await BaseApi.post<unknown>(
      `/booking/page/guest-rsvp-replies/claim`,
    );
    return BookingGuestRsvpClaimResponseSchema.parse(response.data);
  },

  async cancelReservation(
    reservationId: string,
    input: CancelBookingReservationInput,
  ): Promise<void> {
    await BaseApi.post<unknown>(
      `/booking/reservations/${reservationId}/cancel`,
      input,
    );
  },
};

export { BookingApi };
