import { type BookingConference } from "@core/types/booking.contracts";
import { type BookingReservationRecord } from "@backend/booking/booking-reservation.record";
import {
  formatBookingEmailSlotRange,
  formatBookingEmailWhen,
} from "@backend/email/booking-host-email.format";
import { type BookingHostEmailKind } from "@backend/email/booking-host-email.id";
import {
  renderPlainEmail,
  type WelcomeEmailUnsubscribe,
} from "@backend/email/email-layout";

export type BookingHostEmailContentInput = {
  kind: BookingHostEmailKind;
  guestName: string;
  guestEmail: string;
  notes: string | null;
  answers?: readonly { question: string; answer: string }[];
  cancelReason?: string;
  rescheduleReason?: string;
  durationMinutes: number;
  pageTimeZone: string;
  guestTimeZone: string;
  slotStart: Date;
  slotEnd: Date;
  previousSlotStart?: Date;
  conference: BookingConference;
  openInCompassUrl: string;
  unsubscribe?: WelcomeEmailUnsubscribe;
  hostFirstName?: string;
};

function conferenceLine(conference: BookingConference): string | null {
  if (conference === "zoom") {
    return "Video: Zoom (see the calendar event for the link)";
  }
  if (conference === "meet") {
    return "Video: Google Meet (see the calendar event for the link)";
  }
  if (conference === "teams") {
    return "Video: Microsoft Teams (see the calendar event for the link)";
  }
  return null;
}

function buildSubject(input: BookingHostEmailContentInput): string {
  // The host reads this, so the time is in the host's own zone.
  const hostWhen = formatBookingEmailWhen(input.slotStart, input.pageTimeZone);
  switch (input.kind) {
    case "cancelled":
      return `${input.guestName} cancelled your meeting`;
    case "rescheduled":
      return `${input.guestName} moved a meeting to ${hostWhen}`;
    default:
      return `${input.guestName} booked a ${input.durationMinutes}-minute meeting`;
  }
}

function buildHeading(input: BookingHostEmailContentInput): string {
  switch (input.kind) {
    case "cancelled":
      return `${input.guestName} cancelled a meeting`;
    case "rescheduled":
      return `${input.guestName} moved a meeting`;
    default:
      return `${input.guestName} booked a meeting`;
  }
}

function buildBodyParagraphs(input: BookingHostEmailContentInput): string[] {
  const guestWhen = formatBookingEmailSlotRange(
    input.slotStart,
    input.slotEnd,
    input.guestTimeZone,
  );
  const hostWhen =
    input.pageTimeZone === input.guestTimeZone
      ? null
      : formatBookingEmailSlotRange(
          input.slotStart,
          input.slotEnd,
          input.pageTimeZone,
        );

  const lines: string[] = [];
  if (input.kind === "rescheduled" && input.previousSlotStart) {
    lines.push(
      `Previous time (guest): ${formatBookingEmailWhen(input.previousSlotStart, input.guestTimeZone)}`,
    );
    if (hostWhen) {
      lines.push(
        `Previous time (your calendar): ${formatBookingEmailWhen(input.previousSlotStart, input.pageTimeZone)}`,
      );
    }
  }

  lines.push(`When (guest time): ${guestWhen}`);
  if (hostWhen) {
    lines.push(`When (your calendar): ${hostWhen}`);
  }

  lines.push(`Guest: ${input.guestName} (${input.guestEmail})`);

  const video = conferenceLine(input.conference);
  if (video) {
    lines.push(video);
  }

  for (const { question, answer } of input.answers ?? []) {
    lines.push(`${question}: ${answer}`);
  }

  if (input.notes?.trim()) {
    lines.push(`Notes: ${input.notes.trim()}`);
  }

  const reason =
    input.kind === "cancelled"
      ? input.cancelReason
      : input.kind === "rescheduled"
        ? input.rescheduleReason
        : undefined;
  if (reason?.trim()) {
    lines.push(`Reason: ${reason.trim()}`);
  }

  return lines;
}

export function renderBookingHostEmail(input: BookingHostEmailContentInput): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = buildSubject(input);
  const heading = buildHeading(input);
  const paragraphs = buildBodyParagraphs(input);

  return renderPlainEmail({
    subject,
    paragraphs: [`${heading}.`, ...paragraphs],
    cta: { label: "Open in Compass", href: input.openInCompassUrl },
    firstName: input.hostFirstName,
    unsubscribe: input.unsubscribe && {
      httpsUrl: input.unsubscribe.httpsUrl,
      label: "Turn off booking alert emails",
    },
  });
}

export function durationMinutesForHostEmail(
  reservation: BookingReservationRecord,
  pageDurationMinutes: number,
): number {
  const computed = Math.round(
    (reservation.slotEnd.getTime() - reservation.slotStart.getTime()) / 60_000,
  );
  return computed > 0 ? computed : pageDurationMinutes;
}
