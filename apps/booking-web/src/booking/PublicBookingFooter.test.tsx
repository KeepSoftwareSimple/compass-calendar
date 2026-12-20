import { PublicBookingFooter } from "@booking-web/booking/PublicBookingFooter";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "bun:test";

describe("PublicBookingFooter", () => {
  it("keeps the setup link in the same tab on the meeting page", () => {
    render(<PublicBookingFooter />);

    const link = screen.getByRole("link", {
      name: "Set up your own meeting page",
    });
    expect(link).not.toHaveAttribute("target");
  });

  it("opens the setup link in a new tab inside a host's embed", () => {
    render(<PublicBookingFooter framed />);

    const link = screen.getByRole("link", {
      name: "Set up your own meeting page",
    });
    expect(link).toHaveAttribute("href", "/meetings?meetingSetup=1");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener");
  });

  it("opens the owner's calendar link in a new tab inside an embed", () => {
    render(<PublicBookingFooter framed isOwner />);

    expect(
      screen.getByRole("link", { name: "Back to your calendar" }),
    ).toHaveAttribute("target", "_blank");
  });
});
