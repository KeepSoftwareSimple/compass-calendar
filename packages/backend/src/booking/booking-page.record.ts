import { z } from "zod/v4";
import {
  BOOKING_MAX_HORIZON_DAYS,
  BOOKING_MAX_MIN_NOTICE_HOURS,
  BookingAfterBookingUrlSchema,
  BookingBufferMinutesSchema,
  BookingDailyLimitSchema,
  BookingDurationMinutesSchema,
  BookingGuestQuestionSchema,
  BookingMeetingLocationSchema,
  BookingMeetingTypesSchema,
  BookingSlugSchema,
  BookingTimeOffSchema,
  WeeklyAvailabilitySchema,
} from "@core/types/booking.contracts";
import { BookingBrandingSchema } from "@core/types/booking-branding.contracts";
import {
  CalendarIdSchema,
  TimeZoneSchema,
} from "@core/types/domain-primitives";
import { zObjectId } from "@core/types/object-id.schema";

const ObjectIdSchema = zObjectId;

// Existing documents may still store leftover keys from removed host settings
// (`welcomeText`, `bufferMinutes`, `maxBookingsPerDay`, `guestsCanInviteOthers`,
// or `dateOverrides`); they are unused leftover storage, not live fields.
// The live buffer and daily limit use new names (`meetingBufferMinutes`,
// `dailyBookingLimit`) so those leftovers never come back into effect.
// `z.object` strips unknown keys so those documents still parse.
export const BookingPageRecordSchema = z.object({
  _id: ObjectIdSchema,
  userId: ObjectIdSchema,
  bookingSlug: BookingSlugSchema.optional(),
  // Addresses this host used before, newest last. Old links keep resolving to
  // this page, and other hosts cannot claim them.
  previousSlugs: z.array(BookingSlugSchema).readonly().optional(),
  // Set when the host's account is deleted: the page keeps no live address,
  // and these stay held until `retiredUntil`. Only the person whose verified
  // email hashes to `retiredOwnerEmailHash` can claim them back before then.
  retiredSlugs: z.array(BookingSlugSchema).readonly().optional(),
  retiredUntil: z.date().optional(),
  retiredOwnerEmailHash: z.string().optional(),
  enabled: z.boolean(),
  // Mirrors meetingTypes[0] so clients that predate meeting types keep
  // working. Pages saved before meeting types have no `meetingTypes`; read
  // them through `resolveBookingMeetingTypes`.
  durationMinutes: BookingDurationMinutesSchema,
  meetingTypes: BookingMeetingTypesSchema.optional(),
  stripeMerchantId: z
    .string()
    .regex(/^acct_[A-Za-z0-9]+$/)
    .optional(),
  destinationCalendarId: CalendarIdSchema,
  blockingCalendarIds: z.array(CalendarIdSchema).min(1).readonly(),
  // Calendars the host explicitly removed from blockers. Discovery will not
  // put these back; a later PUT that includes them again clears the opt-out.
  optedOutBlockingCalendarIds: z.array(CalendarIdSchema).readonly().optional(),
  timeZone: TimeZoneSchema,
  weeklyAvailability: WeeklyAvailabilitySchema,
  minNoticeHours: z
    .number()
    .int()
    .nonnegative()
    .max(BOOKING_MAX_MIN_NOTICE_HOURS),
  maxHorizonDays: z.number().int().positive().max(BOOKING_MAX_HORIZON_DAYS),
  // Absent on pages saved before these settings: no buffer, no limit.
  meetingBufferMinutes: BookingBufferMinutesSchema.optional(),
  dailyBookingLimit: BookingDailyLimitSchema.optional(),
  // Absent on pages saved before time off: no days off.
  timeOff: BookingTimeOffSchema.optional(),
  guestQuestion: BookingGuestQuestionSchema.optional(),
  meetingLocation: BookingMeetingLocationSchema.optional(),
  afterBookingUrl: BookingAfterBookingUrlSchema.optional(),
  guestEmails: z.boolean().optional(),
  hideInviteAttribution: z.boolean().optional(),
  // The host's color and logo on guest pages. Saved on its own route, so a
  // settings save never touches it.
  branding: BookingBrandingSchema.optional(),
  // Newest last, capped by the repository. Only hashes are stored.
  oneTimeLinks: z
    .array(
      z.object({
        tokenHash: z.string(),
        createdAt: z.date(),
        usedAt: z.date().optional(),
        /** Times the host offered; the link books only inside them. */
        windows: z
          .array(z.object({ start: z.date(), end: z.date() }))
          .optional(),
      }),
    )
    .optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
  hostNoticedAt: z.date().optional(),
  hostNoticedReservationId: ObjectIdSchema.optional(),
});
export type BookingPageRecord = z.infer<typeof BookingPageRecordSchema>;
