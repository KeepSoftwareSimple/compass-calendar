import { fireEvent, render, screen } from "@testing-library/react";
import {
  BOOKING_CANCELLATION_POLICY_MAX_LENGTH,
  type BookingMeetingType,
} from "@core/types/booking.contracts";
import { MeetCancellationPolicyField } from "@web/booking/MeetCancellationPolicyField";
import { MeetPaymentPriceField } from "@web/booking/MeetPaymentPriceField";
import { describe, expect, it, mock } from "bun:test";

const type: BookingMeetingType = {
  id: "default",
  label: "Consultation",
  durationMinutes: 45,
  paymentPrice: { amountMinor: 7500, currency: "usd" },
};

describe("meeting payment draft fields", () => {
  it("commits valid prices on input without blur and reports invalid ones without overwriting the draft", () => {
    const onChange = mock();
    const onInvalidChange = mock();
    const { unmount } = render(
      <MeetPaymentPriceField
        type={type}
        onChange={onChange}
        onInvalidChange={onInvalidChange}
      />,
    );
    const input = screen.getByLabelText("Consultation price (USD)");
    for (const [value, amountMinor] of [
      ["0.50", 50],
      ["123.45", 12345],
      ["999999.99", 99999999],
    ] as const) {
      fireEvent.change(input, { target: { value } });
      expect(onChange).toHaveBeenLastCalledWith({
        amountMinor,
        currency: "usd",
      });
      expect(onInvalidChange).toHaveBeenLastCalledWith(input.id, false);
    }
    const validChanges = onChange.mock.calls.length;
    for (const value of ["0.49", "123.456", "1000000", "-2"]) {
      fireEvent.change(input, { target: { value } });
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(onInvalidChange).toHaveBeenLastCalledWith(input.id, true);
      expect(onChange).toHaveBeenCalledTimes(validChanges);
    }
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(onInvalidChange).toHaveBeenLastCalledWith(input.id, false);
    fireEvent.change(input, { target: { value: "0.01" } });
    unmount();
    expect(onInvalidChange).toHaveBeenLastCalledWith(input.id, false);
  });

  it("commits policy input without blur, and never silently truncates an oversized policy", () => {
    const onChange = mock();
    const onInvalidChange = mock();
    render(
      <MeetCancellationPolicyField
        type={type}
        onChange={onChange}
        onInvalidChange={onInvalidChange}
      />,
    );
    const field = screen.getByLabelText("Consultation cancellation policy");
    fireEvent.change(field, {
      target: { value: "Refund before the meeting." },
    });
    expect(onChange).toHaveBeenLastCalledWith("Refund before the meeting.");
    const oversized = "x".repeat(BOOKING_CANCELLATION_POLICY_MAX_LENGTH + 1);
    fireEvent.change(field, { target: { value: oversized } });
    expect(field).toHaveValue(oversized);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onInvalidChange).toHaveBeenLastCalledWith(field.id, true);
    fireEvent.change(field, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(onInvalidChange).toHaveBeenLastCalledWith(field.id, false);
  });
});
