import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookingShareActions } from "@web/booking/BookingShareActions";
import { describe, expect, it } from "bun:test";

const BOOKING_URL = "https://www.compasscalendar.com/meet/ada";

describe("BookingShareActions", () => {
  it("keeps the website snippets behind one toggle", async () => {
    const user = userEvent.setup({ delay: null });
    render(<BookingShareActions bookingUrl={BOOKING_URL} showOneTimeLink />);

    const toggle = screen.getByRole("button", { name: "Add to your website" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Copy inline embed" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy one-time link" }),
    ).toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Copy inline embed" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy website button" }),
    ).toBeInTheDocument();
  });

  it("offers only the one-time link while the page is off", () => {
    render(<BookingShareActions bookingUrl={null} showOneTimeLink />);

    expect(
      screen.queryByRole("button", { name: "Add to your website" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy one-time link" }),
    ).toBeInTheDocument();
  });
});
