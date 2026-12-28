import { z } from "zod/v4";
import {
  BOOKING_GUEST_REASON_MAX_LENGTH,
  BookingGuestAnswersSchema,
  BookingMeetingTypeIdSchema,
  GUEST_EMAIL_MAX_LENGTH,
  GUEST_NAME_MAX_LENGTH,
  GUEST_NOTES_MAX_LENGTH,
} from "@core/types/booking.contracts";
import { TimeZoneSchema } from "@core/types/domain-primitives";
import { zObjectId } from "@core/types/object-id.schema";

const ObjectIdSchema = zObjectId;

export const BookingOperationKindSchema = z.enum([
  "create",
  "cancel",
  "reschedule",
  "edit",
]);

export const BookingOperationStatusSchema = z.enum([
  "awaiting_payment",
  "pending",
  "submitted",
  "confirmed",
  "compensating",
  "compensated",
  "failed",
]);
export type BookingOperationStatus = z.infer<
  typeof BookingOperationStatusSchema
>;

const BookingOperationBaseSchema = z.strictObject({
  _id: ObjectIdSchema,
  kind: BookingOperationKindSchema,
  status: BookingOperationStatusSchema,
  reservationId: ObjectIdSchema,
  pageId: ObjectIdSchema,
  userId: ObjectIdSchema,
  calendarId: z.string().trim().min(1).max(256),
  eventId: z.string().trim().min(1).max(256).nullable(),
  attemptCount: z.number().int().nonnegative(),
  nextAttemptAt: z.date(),
  lastError: z.string().trim().max(500).nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const BookingHoldPaymentSchema = z.strictObject({
  stripeAccountId: z.string().regex(/^acct_[A-Za-z0-9]+$/),
  sessionId: z
    .string()
    .regex(/^cs_[A-Za-z0-9_]+$/)
    .optional(),
  amountMinor: z.number().int().min(50).max(99999999),
  currency: z.literal("usd"),
  livemode: z.boolean(),
  expiresAt: z.date(),
  checkoutSlug: z.string().min(1).max(128),
  refundId: z.string().optional(),
  refundStatus: z.enum(["succeeded", "failed"]).optional(),
  statusTokenHash: z.string().min(1).max(256),
  paymentIntentId: z
    .string()
    .regex(/^pi_[A-Za-z0-9]+$/)
    .optional(),
});

export const CreateBookingOperationRecordSchema =
  BookingOperationBaseSchema.extend({
    kind: z.literal("create"),
    eventId: z.string().trim().min(1).max(256),
    slotStart: z.date(),
    slotEnd: z.date(),
    guestName: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH),
    guestEmail: z.string().trim().min(1).max(GUEST_EMAIL_MAX_LENGTH),
    notes: z.string().trim().max(GUEST_NOTES_MAX_LENGTH).nullable(),
    answers: BookingGuestAnswersSchema.optional(),
    guestTimeZone: TimeZoneSchema,
    cancelToken: z.string().trim().min(1).max(256),
    payment: BookingHoldPaymentSchema.optional(),
    meetingTypeId: BookingMeetingTypeIdSchema.optional(),
    meetingTypeLabel: z.string().trim().min(1).max(256).optional(),
    // Saved before the calendar write so a retry reuses the Zoom meeting
    // instead of creating a second one.
    zoomMeetingId: z.string().trim().min(1).max(64).optional(),
    zoomJoinUrl: z.url().max(2048).optional(),
  });
export type CreateBookingOperationRecord = z.infer<
  typeof CreateBookingOperationRecordSchema
>;

export const CancelBookingOperationRecordSchema =
  BookingOperationBaseSchema.extend({
    kind: z.literal("cancel"),
  });
export type CancelBookingOperationRecord = z.infer<
  typeof CancelBookingOperationRecordSchema
>;

export const RescheduleBookingOperationRecordSchema =
  BookingOperationBaseSchema.extend({
    kind: z.literal("reschedule"),
    slotStart: z.date(),
    slotEnd: z.date(),
    previousSlotStart: z.date(),
    previousSlotEnd: z.date(),
    guestTimeZone: TimeZoneSchema,
    /** The guest's optional reason, shown in the host's "moved" alert. */
    reason: z
      .string()
      .trim()
      .min(1)
      .max(BOOKING_GUEST_REASON_MAX_LENGTH)
      .optional(),
  });
export type RescheduleBookingOperationRecord = z.infer<
  typeof RescheduleBookingOperationRecordSchema
>;

export const EditBookingOperationRecordSchema =
  BookingOperationBaseSchema.extend({
    kind: z.literal("edit"),
    guestName: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH),
    notes: z.string().trim().max(GUEST_NOTES_MAX_LENGTH).nullable(),
    cancelToken: z.string().trim().min(1).max(256),
  });
export type EditBookingOperationRecord = z.infer<
  typeof EditBookingOperationRecordSchema
>;

export const BookingOperationRecordSchema = z.discriminatedUnion("kind", [
  CreateBookingOperationRecordSchema,
  CancelBookingOperationRecordSchema,
  RescheduleBookingOperationRecordSchema,
  EditBookingOperationRecordSchema,
]);
export type BookingOperationRecord = z.infer<
  typeof BookingOperationRecordSchema
>;

/** Overlap arbitration: exhausted `failed` ops must not block new bookings. */
export const BOOKING_OPERATION_IN_FLIGHT_STATUSES = [
  "pending",
  "submitted",
  "compensating",
] as const satisfies readonly BookingOperationStatus[];

/** Guest create idempotency: same intent can resume after a transient `failed`. */
export const BOOKING_OPERATION_RESUMABLE_CREATE_STATUSES = [
  ...BOOKING_OPERATION_IN_FLIGHT_STATUSES,
  "failed",
] as const satisfies readonly BookingOperationStatus[];

/** Heartbeat and claim: same in-flight set as overlap arbitration. */
export const BOOKING_OPERATION_RECOVERABLE_STATUSES =
  BOOKING_OPERATION_IN_FLIGHT_STATUSES;
