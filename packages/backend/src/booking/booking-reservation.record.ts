import { z } from "zod/v4";
import {
  BOOKING_GUEST_REASON_MAX_LENGTH,
  BookingGuestAnswersSchema,
  BookingMeetingTypeIdSchema,
  BookingReservationStatusSchema,
  GUEST_EMAIL_MAX_LENGTH,
  GUEST_NAME_MAX_LENGTH,
  GUEST_NOTES_MAX_LENGTH,
} from "@core/types/booking.contracts";
import { TimeZoneSchema } from "@core/types/domain-primitives";
import { zObjectId } from "@core/types/object-id.schema";

const ObjectIdSchema = zObjectId;

export const BookingGuestActionSchema = z.enum([
  "booked",
  "cancelled",
  "rescheduled",
]);
export const BookingReservationRecordSchema = z.strictObject({
  _id: ObjectIdSchema,
  pageId: ObjectIdSchema,
  slotStart: z.date(),
  slotEnd: z.date(),
  guestName: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH),
  guestEmail: z.string().trim().min(1).max(GUEST_EMAIL_MAX_LENGTH),
  notes: z.string().trim().max(GUEST_NOTES_MAX_LENGTH).nullable(),
  // Answers to the meeting type's extra questions. Host-only.
  answers: BookingGuestAnswersSchema.optional(),
  guestTimeZone: TimeZoneSchema,
  // Snapshot of the meeting type at booking time. Absent on reservations
  // made before meeting types; the slot length is the source of truth.
  meetingTypeId: BookingMeetingTypeIdSchema.optional(),
  meetingTypeLabel: z.string().trim().min(1).max(256).optional(),
  status: BookingReservationStatusSchema,
  calendarEventId: z.string().trim().min(1).max(256).nullable(),
  // The booking's own Zoom meeting, when the host had Zoom connected.
  zoomMeetingId: z.string().trim().min(1).max(64).optional(),
  zoomJoinUrl: z.url().max(2048).optional(),
  cancelTokenHash: z.string().trim().min(1).max(256),
  lastGuestActionAt: z.date().optional(),
  lastGuestAction: BookingGuestActionSchema.optional(),
  previousSlotStart: z.date().optional(),
  previousSlotEnd: z.date().optional(),
  // Optional note the guest left when cancelling, shown in the host alert.
  cancelReason: z
    .string()
    .trim()
    .min(1)
    .max(BOOKING_GUEST_REASON_MAX_LENGTH)
    .optional(),
  // Optional note the guest left when moving the meeting, for the host alert.
  rescheduleReason: z
    .string()
    .trim()
    .min(1)
    .max(BOOKING_GUEST_REASON_MAX_LENGTH)
    .optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type BookingReservationRecord = z.infer<
  typeof BookingReservationRecordSchema
>;
