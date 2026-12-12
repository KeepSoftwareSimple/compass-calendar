import { Logger } from "@core/logger/winston.logger";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { type BookingReservationRecord } from "@backend/booking/booking-reservation.record";
import { formatBookingEmailSlotRange } from "@backend/email/booking-host-email.format";
import { renderPlainEmail } from "@backend/email/email-layout";
import { emailSendRepository } from "@backend/email/email-send.repository";
import { isWelcomeEmailEnabled } from "@backend/email/welcome-sequence.enrollment";

const logger = Logger("app:email.booking-guest");

const HOUR_MS = 60 * 60 * 1000;

export type BookingGuestEmailKind = "reminder" | "follow-up";

export const isBookingGuestEmailKind = (
  kind: string,
): kind is BookingGuestEmailKind => kind === "reminder" || kind === "follow-up";

/** A day before the meeting, and an hour after it ends. */
export function bookingGuestEmailSendAt(
  kind: BookingGuestEmailKind,
  reservation: Pick<BookingReservationRecord, "slotStart" | "slotEnd">,
): Date {
  return kind === "reminder"
    ? new Date(reservation.slotStart.getTime() - 24 * HOUR_MS)
    : new Date(reservation.slotEnd.getTime() + HOUR_MS);
}

/**
 * Queues the guest's reminder and follow-up when the host turned them on.
 * The row id carries the slot, so a reschedule queues fresh rows and the
 * dispatcher cancels the old ones once their time no longer matches.
 */
export async function enqueueBookingGuestEmails(
  page: BookingPageRecord,
  reservation: BookingReservationRecord,
): Promise<void> {
  if (
    !isWelcomeEmailEnabled() ||
    !page.guestEmails ||
    reservation.status !== "confirmed"
  ) {
    return;
  }

  const now = Date.now();
  const kinds: BookingGuestEmailKind[] = ["reminder", "follow-up"];
  const rows = kinds.flatMap((kind) => {
    const sendAt = bookingGuestEmailSendAt(kind, reservation);
    if (sendAt.getTime() <= now) {
      return [];
    }
    return [
      {
        _id: `booking-guest:${reservation._id.toHexString()}:${reservation.slotStart.getTime()}:${kind}`,
        userId: page.userId,
        sequence: "booking-guest" as const,
        stepKey: kind,
        reservationId: reservation._id,
        status: "queued" as const,
        sendAt,
        nextAttemptAt: sendAt,
      },
    ];
  });

  try {
    await emailSendRepository.insertMany(rows);
  } catch (error) {
    logger.error("Failed to enqueue booking guest emails", {
      reservationId: reservation._id.toHexString(),
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export function renderBookingGuestEmail(input: {
  kind: BookingGuestEmailKind;
  hostName: string;
  guestName: string;
  guestTimeZone: string;
  slotStart: Date;
  slotEnd: Date;
  meetLink: string | null;
  location?: string | null;
  bookingUrl: string | null;
}): { subject: string; html: string; text: string } {
  const firstName = input.guestName.trim().split(/\s+/)[0];
  const signOff = "Compass Calendar";

  if (input.kind === "follow-up") {
    return renderPlainEmail({
      subject: `Thanks for meeting with ${input.hostName}`,
      paragraphs: [
        `Thanks for meeting with ${input.hostName}.`,
        ...(input.bookingUrl ? ["Want to talk again? Book another time."] : []),
      ],
      cta: input.bookingUrl
        ? { label: "Book another time", href: input.bookingUrl }
        : undefined,
      firstName,
      signOff,
    });
  }

  const when = formatBookingEmailSlotRange(
    input.slotStart,
    input.slotEnd,
    input.guestTimeZone,
  );
  return renderPlainEmail({
    subject: `Reminder: meeting with ${input.hostName}`,
    paragraphs: [
      `This is a reminder of your meeting with ${input.hostName}.`,
      `When: ${when}`,
      ...(input.location ? [`Where: ${input.location}`] : []),
      "To reschedule or cancel, use the links in your calendar invite.",
    ],
    cta: input.meetLink
      ? { label: "Join the meeting", href: input.meetLink }
      : undefined,
    firstName,
    signOff,
  });
}
