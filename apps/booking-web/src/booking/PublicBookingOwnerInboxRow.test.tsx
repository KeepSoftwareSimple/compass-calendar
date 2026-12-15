import { PublicBookingOwnerInboxRow } from "@booking-web/booking/PublicBookingOwnerInboxRow";
import { render, screen } from "@testing-library/react";
import { HostUpcomingBookingReservationSchema } from "@core/types/booking.contracts";
import { describe, expect, it } from "bun:test";

describe("PublicBookingOwnerInboxRow", () => {
  const booking = HostUpcomingBookingReservationSchema.parse({
    reservationId: "507f1f77bcf86cd799439011",
    guestName: "Ada Lovelace",
    guestEmail: "ada@example.com",
    slotStart: "2026-10-31T13:00:00.000Z",
    slotEnd: "2026-10-31T13:30:00.000Z",
    durationMinutes: 30,
    meetLink: "https://meet.google.com/abc-defg-hij",
  });

  it("renders a join link only for http or https meet URLs", () => {
    const { rerender } = render(
      <ul>
        <PublicBookingOwnerInboxRow
          booking={booking}
          cancelPending={false}
          hostTimeZone="UTC"
          onCancel={() => {}}
        />
      </ul>,
    );
    const link = screen.getByRole("link", { name: "Join meeting" });
    expect(link).toHaveAttribute(
      "href",
      "https://meet.google.com/abc-defg-hij",
    );

    rerender(
      <ul>
        <PublicBookingOwnerInboxRow
          booking={{ ...booking, meetLink: "javascript:alert(1)" }}
          cancelPending={false}
          hostTimeZone="UTC"
          onCancel={() => {}}
        />
      </ul>,
    );
    expect(
      screen.queryByRole("link", { name: "Join meeting" }),
    ).not.toBeInTheDocument();
  });
});
