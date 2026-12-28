import { renderBookingHostEmail } from "@backend/email/booking-host-email.content";
import { describe, expect, it } from "bun:test";

describe("renderBookingHostEmail", () => {
  const base = {
    guestName: "Alex Guest",
    guestEmail: "alex@example.com",
    notes: "Bring questions",
    durationMinutes: 30,
    pageTimeZone: "America/Los_Angeles",
    guestTimeZone: "America/New_York",
    slotStart: new Date("2026-10-24T17:00:00.000Z"),
    slotEnd: new Date("2026-10-24T17:30:00.000Z"),
    conference: "meet" as const,
    openInCompassUrl: "https://app.compasscalendar.com/week/2026-10-24",
    unsubscribe: {
      httpsUrl:
        "https://api.example.com/api/email/unsubscribe?token=abc&scope=booking-host",
      listUnsubscribeHeader: "<mailto:unsubscribe@mail.compasscalendar.com>",
    },
  };

  it("renders booked, cancelled, and rescheduled variants with guest and host times", () => {
    for (const kind of ["booked", "cancelled", "rescheduled"] as const) {
      const rendered = renderBookingHostEmail({
        ...base,
        kind,
        previousSlotStart:
          kind === "rescheduled"
            ? new Date("2026-10-23T17:00:00.000Z")
            : undefined,
      });
      expect(rendered.subject.length).toBeGreaterThan(0);
      expect(rendered.html).toContain("Alex Guest");
      expect(rendered.html).toContain("America/New_York");
      expect(rendered.html).toContain("America/Los_Angeles");
      expect(rendered.text).toContain("Open in Compass");
      expect(rendered.html).toContain("Turn off booking alert emails");
    }
  });

  it("shows the guest's cancel reason only on cancelled emails", () => {
    const cancelled = renderBookingHostEmail({
      ...base,
      kind: "cancelled",
      cancelReason: "Something came up",
    });
    expect(cancelled.text).toContain("Reason: Something came up");

    const booked = renderBookingHostEmail({
      ...base,
      kind: "booked",
      cancelReason: "Something came up",
    });
    expect(booked.text).not.toContain("Reason:");
  });

  it("shows the guest's reschedule reason on moved-meeting emails", () => {
    const moved = renderBookingHostEmail({
      ...base,
      kind: "rescheduled",
      previousSlotStart: new Date("2026-10-23T17:00:00.000Z"),
      rescheduleReason: "Flight moved",
    });
    expect(moved.text).toContain("Reason: Flight moved");
  });

  it("lists the guest's answers, escaped in the html", () => {
    const rendered = renderBookingHostEmail({
      ...base,
      kind: "booked",
      answers: [
        { question: "Company", answer: "Acme <b>Inc</b>" },
        { question: "Plan", answer: "Pro" },
      ],
    });
    expect(rendered.text).toContain("Company: Acme <b>Inc</b>");
    expect(rendered.text).toContain("Plan: Pro");
    expect(rendered.html).toContain("Company: Acme &lt;b&gt;Inc&lt;/b&gt;");
  });

  it("puts a moved meeting's new time in the host's zone in the subject", () => {
    const rendered = renderBookingHostEmail({
      ...base,
      kind: "rescheduled",
      previousSlotStart: new Date("2026-10-23T17:00:00.000Z"),
    });
    expect(rendered.subject).toContain("America/Los_Angeles");
    expect(rendered.subject).not.toContain("America/New_York");
  });

  it("greets the host by first name when known", () => {
    const named = renderBookingHostEmail({
      ...base,
      kind: "booked",
      hostFirstName: "Sam",
    });
    expect(named.text).toStartWith("Hey Sam,");

    const unnamed = renderBookingHostEmail({ ...base, kind: "booked" });
    expect(unnamed.text).toStartWith("Hey there,");
  });
});
