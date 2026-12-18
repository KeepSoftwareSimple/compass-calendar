import { z } from "zod/v4";
import {
  BOOKING_MAX_MEETING_TYPES,
  BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH,
  BookingBufferMinutesSchema,
  BookingDurationMinutesSchema,
  BookingGuestQuestionSchema,
  BookingMeetingLocationSchema,
  WeeklyAvailabilitySchema,
} from "@core/types/booking.contracts";
import { TimeZoneSchema } from "@core/types/domain-primitives";

/**
 * A Calendly personal access token. The API uses it for one import and never
 * stores it.
 */
export const CalendlyImportInputSchema = z.strictObject({
  token: z
    .string()
    .trim()
    .min(1, { message: "Paste your Calendly token" })
    .max(4096),
});
export type CalendlyImportInput = z.infer<typeof CalendlyImportInputSchema>;

export const CalendlyImportedMeetingTypeSchema = z.strictObject({
  label: z.string().trim().min(1).max(BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH),
  durationMinutes: BookingDurationMinutesSchema,
  /** Calendly's own length, so the form can say when it was rounded. */
  calendlyDurationMinutes: z.number().int().positive(),
});
export type CalendlyImportedMeetingType = z.infer<
  typeof CalendlyImportedMeetingTypeSchema
>;

/**
 * What a Calendly account maps to on a Meeting page. Nothing is saved: the
 * host reviews it in Settings and saves as usual. Empty `meetingTypes` or
 * `weeklyAvailability` means Calendly had nothing usable, so the form keeps
 * its own.
 */
export const CalendlyImportResultSchema = z.strictObject({
  meetingTypes: z
    .array(CalendlyImportedMeetingTypeSchema)
    .max(BOOKING_MAX_MEETING_TYPES)
    .readonly(),
  /** Active Calendly event types that did not fit or are not one-on-one. */
  skippedEventTypes: z.array(z.string()).readonly(),
  weeklyAvailability: WeeklyAvailabilitySchema,
  timeZone: TimeZoneSchema.nullable(),
  meetingBufferMinutes: BookingBufferMinutesSchema,
  meetingLocation: BookingMeetingLocationSchema,
  guestQuestion: BookingGuestQuestionSchema,
});
export type CalendlyImportResult = z.infer<typeof CalendlyImportResultSchema>;
