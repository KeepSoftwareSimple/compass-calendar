import { type ObjectId } from "mongodb";
import {
  type BookingBranding,
  BookingBrandingSchema,
  EMPTY_BOOKING_BRANDING,
  hasBookingBranding,
  PutBookingBrandingInputSchema,
} from "@core/types/booking-branding.contracts";
import { bookingError } from "@backend/booking/booking.error";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { bookingPageRepository } from "@backend/booking/booking-page.repository";

/** The branding guests see, or nothing when the host kept the Compass look. */
export const publicBookingBranding = (
  page: Pick<BookingPageRecord, "branding">,
): { branding?: BookingBranding } =>
  hasBookingBranding(page.branding) ? { branding: page.branding } : {};

class BookingBrandingService {
  async getBranding(userId: ObjectId): Promise<BookingBranding> {
    const page = await bookingPageRepository.findByUserId(userId);
    return BookingBrandingSchema.parse(
      page?.branding ?? EMPTY_BOOKING_BRANDING,
    );
  }

  async putBranding(
    userId: ObjectId,
    input: unknown,
  ): Promise<BookingBranding> {
    const branding = PutBookingBrandingInputSchema.parse(input);
    const saved = await bookingPageRepository.setBranding(userId, branding);
    if (!saved) {
      throw bookingError("PAGE_NOT_FOUND", "Save your meeting page first");
    }
    return branding;
  }
}

export const bookingBrandingService = new BookingBrandingService();
