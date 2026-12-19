import { useId, useState } from "react";
import {
  type BookingMeetingType,
  MeetPaymentPriceSchema,
} from "@core/types/booking.contracts";
import { BOOKING_TEXT_INPUT_CLASS_NAME } from "@web/booking/booking-form.styles";

export function MeetPaymentPriceField({
  type,
  onChange,
}: {
  type: BookingMeetingType;
  onChange: (price: BookingMeetingType["paymentPrice"]) => void;
}) {
  const id = useId();
  const [raw, setRaw] = useState<string | null>(null);
  const amount = type.paymentPrice?.amountMinor;
  const value = raw ?? (amount === undefined ? "" : (amount / 100).toFixed(2));
  const price = MeetPaymentPriceSchema.safeParse({
    currency: "usd",
    amountMinor: Math.round(Number(value) * 100),
  });
  const valid =
    value.trim() === "" || (/^\d+(\.\d{0,2})?$/.test(value) && price.success);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm text-text">
        {type.label || "Meeting"} price (USD)
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        className={BOOKING_TEXT_INPUT_CLASS_NAME}
        placeholder="Free"
        value={value}
        aria-invalid={!valid || undefined}
        aria-describedby={!valid ? `${id}-error` : undefined}
        onChange={(event) => setRaw(event.currentTarget.value)}
        onBlur={() => {
          if (!valid) return;
          onChange(value.trim() && price.success ? price.data : undefined);
          setRaw(null);
        }}
      />
      {!valid ? (
        <p id={`${id}-error`} className="text-error text-sm">
          Enter a price of at least $0.50 or leave it blank.
        </p>
      ) : null}
    </div>
  );
}
