import {
  BookingNewMeetingsClaimReservationSchema,
  CreateBookingReservationInputSchema,
  GUEST_EMAIL_MAX_LENGTH,
  GUEST_NAME_MAX_LENGTH,
  GUEST_NOTES_MAX_LENGTH,
  HostUpcomingBookingReservationSchema,
  PatchBookingReservationInputSchema,
  PublicGetBookingReservationResponseSchema,
} from "@core/types/booking.contracts";
import {
  CreateBookingOperationRecordSchema,
  EditBookingOperationRecordSchema,
} from "@backend/booking/booking-operation.record";
import { BookingReservationRecordSchema } from "@backend/booking/booking-reservation.record";
import { describe, expect, it } from "bun:test";

/**
 * A guest's name, email, and notes are accepted once at
 * `CreateBookingReservationInputSchema`, then stored, re-served to the guest,
 * and listed for the host. Every one of those shapes has to carry the same
 * bound: if the accepting end grows past a shape downstream of it, the booking
 * is taken and then fails to parse on read, which 500s the guest's own
 * confirmation page and the host's inbox for a name the product just allowed.
 *
 * These pin the bound to the owning constant at the one length that can tell
 * the difference, so raising a constant without carrying it through fails here
 * instead of in production.
 */

type FieldSchema = { safeParse: (value: unknown) => { success: boolean } };

const field = (shape: Record<string, unknown>, key: string): FieldSchema =>
  shape[key] as FieldSchema;

const guestNameFields = (): [string, FieldSchema][] => [
  [
    "CreateBookingReservationInputSchema.guestName",
    field(CreateBookingReservationInputSchema.shape, "guestName"),
  ],
  [
    "BookingReservationRecordSchema.guestName",
    field(BookingReservationRecordSchema.shape, "guestName"),
  ],
  [
    "CreateBookingOperationRecordSchema.guestName",
    field(CreateBookingOperationRecordSchema.shape, "guestName"),
  ],
  [
    "EditBookingOperationRecordSchema.guestName",
    field(EditBookingOperationRecordSchema.shape, "guestName"),
  ],
  [
    "PublicGetBookingReservationResponseSchema.guestName",
    field(PublicGetBookingReservationResponseSchema.shape, "guestName"),
  ],
  [
    "PatchBookingReservationInputSchema.name",
    field(PatchBookingReservationInputSchema.shape, "name"),
  ],
  [
    "HostUpcomingBookingReservationSchema.guestName",
    field(HostUpcomingBookingReservationSchema.shape, "guestName"),
  ],
  [
    "BookingNewMeetingsClaimReservationSchema.guestName",
    field(BookingNewMeetingsClaimReservationSchema.shape, "guestName"),
  ],
];

const guestEmailFields = (): [string, FieldSchema][] => [
  [
    "CreateBookingReservationInputSchema.guestEmail",
    field(CreateBookingReservationInputSchema.shape, "guestEmail"),
  ],
  [
    "BookingReservationRecordSchema.guestEmail",
    field(BookingReservationRecordSchema.shape, "guestEmail"),
  ],
  [
    "CreateBookingOperationRecordSchema.guestEmail",
    field(CreateBookingOperationRecordSchema.shape, "guestEmail"),
  ],
  [
    "HostUpcomingBookingReservationSchema.guestEmail",
    field(HostUpcomingBookingReservationSchema.shape, "guestEmail"),
  ],
];

const guestNotesFields = (): [string, FieldSchema][] => [
  [
    "CreateBookingReservationInputSchema.notes",
    field(CreateBookingReservationInputSchema.shape, "notes"),
  ],
  [
    "BookingReservationRecordSchema.notes",
    field(BookingReservationRecordSchema.shape, "notes"),
  ],
  [
    "CreateBookingOperationRecordSchema.notes",
    field(CreateBookingOperationRecordSchema.shape, "notes"),
  ],
  [
    "EditBookingOperationRecordSchema.notes",
    field(EditBookingOperationRecordSchema.shape, "notes"),
  ],
  [
    "PublicGetBookingReservationResponseSchema.notes",
    field(PublicGetBookingReservationResponseSchema.shape, "notes"),
  ],
  [
    "PatchBookingReservationInputSchema.notes",
    field(PatchBookingReservationInputSchema.shape, "notes"),
  ],
];

describe("guest field bounds across the booking reservation path", () => {
  it("accepts a guest name at exactly the shared maximum everywhere", () => {
    const atMax = "a".repeat(GUEST_NAME_MAX_LENGTH);
    for (const [name, schema] of guestNameFields()) {
      expect(`${name}: ${schema.safeParse(atMax).success}`).toBe(
        `${name}: true`,
      );
    }
  });

  it("rejects a guest name one character past the shared maximum everywhere", () => {
    const pastMax = "a".repeat(GUEST_NAME_MAX_LENGTH + 1);
    for (const [name, schema] of guestNameFields()) {
      expect(`${name}: ${schema.safeParse(pastMax).success}`).toBe(
        `${name}: false`,
      );
    }
  });

  it("accepts a guest email at exactly the shared maximum everywhere", () => {
    const local = "a".repeat(GUEST_EMAIL_MAX_LENGTH - "@example.com".length);
    const atMax = `${local}@example.com`;
    expect(atMax).toHaveLength(GUEST_EMAIL_MAX_LENGTH);
    for (const [name, schema] of guestEmailFields()) {
      expect(`${name}: ${schema.safeParse(atMax).success}`).toBe(
        `${name}: true`,
      );
    }
  });

  it("rejects a guest email one character past the shared maximum everywhere", () => {
    const local = "a".repeat(
      GUEST_EMAIL_MAX_LENGTH - "@example.com".length + 1,
    );
    const pastMax = `${local}@example.com`;
    for (const [name, schema] of guestEmailFields()) {
      expect(`${name}: ${schema.safeParse(pastMax).success}`).toBe(
        `${name}: false`,
      );
    }
  });

  it("accepts guest notes at exactly the shared maximum everywhere", () => {
    const atMax = "a".repeat(GUEST_NOTES_MAX_LENGTH);
    for (const [name, schema] of guestNotesFields()) {
      expect(`${name}: ${schema.safeParse(atMax).success}`).toBe(
        `${name}: true`,
      );
    }
  });

  it("rejects guest notes one character past the shared maximum everywhere", () => {
    const pastMax = "a".repeat(GUEST_NOTES_MAX_LENGTH + 1);
    for (const [name, schema] of guestNotesFields()) {
      expect(`${name}: ${schema.safeParse(pastMax).success}`).toBe(
        `${name}: false`,
      );
    }
  });
});
