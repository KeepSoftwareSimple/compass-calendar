import { ObjectId } from "mongodb";
import { type BookingReservationRecord } from "@backend/booking/booking-reservation.record";
import {
  bookingGuestEmailLedgerId,
  bookingGuestEmailSendAt,
  renderBookingGuestEmail,
} from "@backend/email/booking-guest-email";
import { describe, expect, it } from "bun:test";

const slotStart = new Date("2027-01-08T16:00:00Z");
const slotEnd = new Date("2027-01-08T16:30:00Z");

describe("Compass Meetings reminders", () => {
  it("uses the same 24-hour schedule for both recipients", () => {
    const booking = {
      slotStart,
      slotEnd,
      createdAt: new Date("2027-01-05T15:00:00Z"),
    };
    for (const kind of ["reminder", "host-reminder"] as const) {
      expect(bookingGuestEmailSendAt(kind, booking).toISOString()).toBe(
        "2027-01-07T16:00:00.000Z",
      );
    }
  });

  it("uses a one-hour reminder when a reschedule leaves less than one day", () => {
    expect(
      bookingGuestEmailSendAt("reminder", {
        slotStart,
        slotEnd,
        createdAt: new Date("2027-01-01T12:00:00Z"),
        lastGuestActionAt: new Date("2027-01-08T13:00:00Z"),
      }).toISOString(),
    ).toBe("2027-01-08T15:00:00.000Z");
  });

  it("keeps each recipient and each revision independently idempotent", () => {
    const booking = {
      _id: new ObjectId(),
      slotStart,
      slotEnd,
      createdAt: new Date("2027-01-05T15:00:00Z"),
    } as BookingReservationRecord;
    const backToSameSlot = {
      ...booking,
      lastGuestActionAt: new Date("2027-01-06T15:00:00Z"),
    };
    expect(bookingGuestEmailLedgerId("reminder", booking)).not.toBe(
      bookingGuestEmailLedgerId("reminder", backToSameSlot),
    );
    expect(bookingGuestEmailLedgerId("reminder", booking)).not.toBe(
      bookingGuestEmailLedgerId("host-reminder", booking),
    );
  });

  for (const kind of ["reminder", "host-reminder"] as const) {
    it(`includes direct meeting actions in both formats for ${kind}`, () => {
      const { subject, html, text } = renderBookingGuestEmail({
        kind,
        hostName: "Sam Host",
        hostFirstName: "Sam",
        guestName: "Alex Guest",
        pageTimeZone: "America/Los_Angeles",
        guestTimeZone: "America/New_York",
        slotStart,
        slotEnd,
        meetLink: "https://meet.example.com/example",
        bookingUrl: null,
        actionUrls: {
          rescheduleUrl:
            "https://compasscalendar.com/meet/reschedule/id?token=demo",
          cancelUrl: "https://compasscalendar.com/meet/cancel/id?token=demo",
        },
      });
      expect(subject).toContain(
        kind === "reminder" ? "Sam Host" : "Alex Guest",
      );
      for (const body of [html, text]) {
        expect(body).toContain("Join the meeting");
        expect(body).toContain("/meet/reschedule/id?token=demo");
        expect(body).toContain("/meet/cancel/id?token=demo");
      }
    });
  }
});
