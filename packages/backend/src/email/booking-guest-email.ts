import { Logger } from "@core/logger/winston.logger";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { type BookingReservationRecord } from "@backend/booking/booking-reservation.record";
import mongoService from "@backend/common/services/mongo.service";
import { formatBookingEmailSlotRange } from "@backend/email/booking-host-email.format";
import { renderPlainEmail } from "@backend/email/email-layout";
import { emailSendRepository } from "@backend/email/email-send.repository";
import { isWelcomeEmailEnabled } from "@backend/email/welcome-sequence.enrollment";

const logger = Logger("app:email.booking-guest");

const HOUR_MS = 60 * 60 * 1000;

export type BookingGuestEmailKind = "reminder" | "host-reminder" | "follow-up";

export const isBookingGuestEmailKind = (
  kind: string,
): kind is BookingGuestEmailKind =>
  kind === "reminder" || kind === "host-reminder" || kind === "follow-up";

/** Remind a day before, or one hour before a same-day booking. The
 * confirmation/invite is already a heads-up for meetings booked under an hour out. */
export function bookingGuestEmailSendAt(
  kind: BookingGuestEmailKind,
  reservation: Pick<
    BookingReservationRecord,
    "slotStart" | "slotEnd" | "createdAt" | "lastGuestActionAt"
  >,
): Date {
  if (kind === "follow-up") {
    return new Date(reservation.slotEnd.getTime() + HOUR_MS);
  }
  const start = reservation.slotStart.getTime();
  const changedAt = (
    reservation.lastGuestActionAt ?? reservation.createdAt
  ).getTime();
  const lead = start - changedAt > 24 * HOUR_MS ? 24 : 1;
  return new Date(start - lead * HOUR_MS);
}

export function bookingReminderRevision(
  reservation: BookingReservationRecord,
): number {
  return (reservation.lastGuestActionAt ?? reservation.createdAt).getTime();
}

export function bookingGuestEmailLedgerId(
  kind: BookingGuestEmailKind,
  reservation: BookingReservationRecord,
): string {
  const revision =
    kind === "follow-up" ? "" : `:${bookingReminderRevision(reservation)}`;
  return `booking-guest:${reservation._id.toHexString()}:${reservation.slotStart.getTime()}${revision}:${kind}`;
}

/** Use the shared delivery ledger so reminders don't depend on the calendar provider. */
export async function enqueueBookingGuestEmails(
  page: BookingPageRecord,
  reservation: BookingReservationRecord,
): Promise<void> {
  if (!isWelcomeEmailEnabled() || reservation.status !== "confirmed") {
    return;
  }

  const now = Date.now();
  const kinds: BookingGuestEmailKind[] = [
    "reminder",
    "host-reminder",
    ...(page.guestEmails ? ["follow-up" as const] : []),
  ];
  const rows = kinds.flatMap((kind) => {
    const sendAt = bookingGuestEmailSendAt(kind, reservation);
    if (sendAt.getTime() <= now) {
      return [];
    }
    return [
      {
        _id: bookingGuestEmailLedgerId(kind, reservation),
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

export function loadBookingReminderHost(userId: BookingPageRecord["userId"]) {
  return mongoService.user.findOne(
    { _id: userId },
    {
      projection: {
        email: 1,
        name: 1,
        firstName: 1,
        isSynthetic: 1,
        emailPreferences: 1,
      },
    },
  );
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
  hostFirstName?: string;
  pageTimeZone?: string;
  actionUrls?: { rescheduleUrl: string; cancelUrl: string };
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

  const isHost = input.kind === "host-reminder";
  const otherPerson = isHost ? input.guestName : input.hostName;
  const when = formatBookingEmailSlotRange(
    input.slotStart,
    input.slotEnd,
    isHost ? (input.pageTimeZone ?? input.guestTimeZone) : input.guestTimeZone,
  );
  return renderPlainEmail({
    subject: `Reminder: meeting with ${otherPerson}`,
    paragraphs: [
      `You have a meeting coming up with ${otherPerson}.`,
      `When: ${when}`,
      ...(input.location ? [`Where: ${input.location}`] : []),
      ...(input.actionUrls
        ? ["Need a different time?"]
        : ["To reschedule or cancel, use the links in your calendar invite."]),
    ],
    cta: input.meetLink
      ? { label: "Join the meeting", href: input.meetLink }
      : undefined,
    actionLinks: input.actionUrls
      ? [
          { label: "Reschedule", href: input.actionUrls.rescheduleUrl },
          { label: "Cancel meeting", href: input.actionUrls.cancelUrl },
        ]
      : undefined,
    firstName: isHost ? input.hostFirstName : firstName,
    signOff,
  });
}
