import { PublicBookingGuestForm } from "@booking-web/booking/PublicBookingGuestForm";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "bun:test";

const baseProps = {
  disabled: false,
  submitDisabled: false,
  durationMinutes: 60,
  guestTimeZone: "UTC",
  values: { guestName: "", guestEmail: "", notes: "", answers: {} },
  onChange: () => {},
  onSubmit: () => {},
};

describe("PublicBookingGuestForm", () => {
  it("shows the host's cancellation policy before the guest pays", () => {
    render(
      <PublicBookingGuestForm
        {...baseProps}
        priceLabel="$150"
        cancellationPolicy="Full refund if you cancel 24 hours ahead."
      />,
    );

    expect(
      screen.getByText("Full refund if you cancel 24 hours ahead."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Contact the host about refunds/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Pay $150 with Stripe" }),
    ).toBeInTheDocument();
  });

  it("points guests to the host about refunds when no policy is set", () => {
    render(<PublicBookingGuestForm {...baseProps} priceLabel="$150" />);

    expect(
      screen.getByText(/Contact the host about refunds if you cancel/),
    ).toBeInTheDocument();
  });

  it("shows no payment terms on a free meeting", () => {
    render(
      <PublicBookingGuestForm
        {...baseProps}
        cancellationPolicy="Full refund if you cancel 24 hours ahead."
      />,
    );

    expect(screen.queryByText(/Cancellation policy/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirm meeting" }),
    ).toBeInTheDocument();
  });
});
