import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookingShareActions } from "@web/booking/BookingShareActions";
import { describe, expect, it, spyOn } from "bun:test";

const BOOKING_URL = "https://www.compasscalendar.com/meet/ada";

describe("BookingShareActions", () => {
  it("keeps the website snippets behind one toggle", async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <BookingShareActions
        bookingUrl={BOOKING_URL}
        messageReady
        showOneTimeLink
      />,
    );

    expect(
      screen.getByRole("button", { name: "Copy booking message" }),
    ).toBeInTheDocument();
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
    render(
      <BookingShareActions bookingUrl={null} messageReady showOneTimeLink />,
    );

    expect(
      screen.queryByRole("button", { name: "Copy booking message" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add to your website" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy one-time link" }),
    ).toBeInTheDocument();
  });

  it("copies a paste-ready message for a confirmed bookable free link", async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <BookingShareActions
        bookingUrl={BOOKING_URL}
        messageReady
        showOneTimeLink={false}
      />,
    );

    const writeText = spyOn(
      navigator.clipboard,
      "writeText",
    ).mockResolvedValue();
    try {
      await user.click(
        screen.getByRole("button", { name: "Copy booking message" }),
      );
      expect(writeText).toHaveBeenCalledWith(
        `Here's my booking link if you'd like to pick a time that works for you: ${BOOKING_URL}`,
      );
    } finally {
      writeText.mockRestore();
    }
    expect(
      screen.queryByRole("button", { name: "Copy one-time link" }),
    ).not.toBeInTheDocument();
  });

  it("uses compact buttons in settings density so three actions fit one row", () => {
    render(
      <BookingShareActions
        bookingUrl={BOOKING_URL}
        density="settings"
        messageReady
        showOneTimeLink
      />,
    );

    const message = screen.getByRole("button", {
      name: "Copy booking message",
    });
    expect(message.className).toContain("text-xs");
    expect(message.className).toContain("whitespace-nowrap");
    const row = message.parentElement;
    expect(row?.className).toContain("flex-nowrap");
  });

  it("withholds the message until bookability is confirmed and the URL is safe", () => {
    const { rerender } = render(
      <BookingShareActions
        bookingUrl={BOOKING_URL}
        messageReady={false}
        showOneTimeLink={false}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Copy booking message" }),
    ).not.toBeInTheDocument();

    rerender(
      <BookingShareActions
        bookingUrl="javascript:alert(1)"
        messageReady
        showOneTimeLink={false}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Copy booking message" }),
    ).not.toBeInTheDocument();
  });
});
