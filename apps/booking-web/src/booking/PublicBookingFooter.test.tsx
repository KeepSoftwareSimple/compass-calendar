import { PublicBookingFooter } from "@booking-web/booking/PublicBookingFooter";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "bun:test";

describe("PublicBookingFooter", () => {
  it("keeps the setup link in the same tab on the meeting page", () => {
    render(<PublicBookingFooter />);

    const link = screen.getByRole("link", {
      name: "Make your own free booking page",
    });
    expect(link).not.toHaveAttribute("target");
  });

  it("opens the setup link in a new tab inside a host's embed", () => {
    render(<PublicBookingFooter framed />);

    const link = screen.getByRole("link", {
      name: "Make your own free booking page",
    });
    expect(link).toHaveAttribute(
      "href",
      "/meet?utm_source=compass_meet&utm_medium=booking_page&utm_campaign=booked_with&utm_content=other",
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener");
  });

  it("tags the link with the page it was shown on", () => {
    render(<PublicBookingFooter surface="confirmation" />);

    expect(
      screen.getByText("Booked with Compass Meetings."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Make your own free booking page" }),
    ).toHaveAttribute(
      "href",
      "/meet?utm_source=compass_meet&utm_medium=booking_page&utm_campaign=booked_with&utm_content=confirmation",
    );
  });

  it("opens the owner's calendar link in a new tab inside an embed", () => {
    render(<PublicBookingFooter framed isOwner />);

    expect(
      screen.getByRole("link", { name: "Back to your calendar" }),
    ).toHaveAttribute("target", "_blank");
  });
});
