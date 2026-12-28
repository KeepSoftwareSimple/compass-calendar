import { useEffect, useId, useState } from "react";
import {
  type BookingMeetingType,
  MeetPaymentPriceSchema,
} from "@core/types/booking.contracts";
import { BOOKING_TEXT_INPUT_CLASS_NAME } from "@web/booking/booking-form.styles";

/** Empty is a valid free price; null is invalid input. */
function parsePrice(value: string): BookingMeetingType["paymentPrice"] | null {
  if (value.trim() === "") return undefined;
  if (!/^\d+(\.\d{0,2})?$/.test(value)) return null;
  const parsed = MeetPaymentPriceSchema.safeParse({
    currency: "usd",
    amountMinor: Math.round(Number(value) * 100),
  });
  return parsed.success ? parsed.data : null;
}

export function MeetPaymentPriceField({
  type,
  onChange,
  onInvalidChange,
}: {
  type: BookingMeetingType;
  onChange: (price: BookingMeetingType["paymentPrice"]) => void;
  onInvalidChange: (id: string, invalid: boolean) => void;
}) {
  const id = useId();
  const [raw, setRaw] = useState<string | null>(null);
  const amount = type.paymentPrice?.amountMinor;
  const value = raw ?? (amount === undefined ? "" : (amount / 100).toFixed(2));
  const valid = parsePrice(value) !== null;
  // Removing a type (or losing payment access) also removes its draft error.
  useEffect(() => () => onInvalidChange(id, false), [id, onInvalidChange]);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="min-w-0 truncate text-sm text-text">
          {type.label || "Meeting"}
        </label>
        <input
          id={id}
          aria-label={`${type.label || "Meeting"} price (USD)`}
          type="text"
          inputMode="decimal"
          className={`${BOOKING_TEXT_INPUT_CLASS_NAME} w-32 shrink-0`}
          placeholder="Free"
          value={value}
          aria-invalid={!valid || undefined}
          aria-describedby={!valid ? `${id}-error` : undefined}
          onChange={(event) => {
            const next = event.currentTarget.value;
            setRaw(next);
            const parsed = parsePrice(next);
            onInvalidChange(id, parsed === null);
            // Commit valid input as it is typed. Keyboard save may run before a
            // blur-triggered React state update can otherwise take effect.
            if (parsed !== null) onChange(parsed);
          }}
          onBlur={() => {
            if (valid) setRaw(null);
          }}
        />
      </div>
      {!valid ? (
        <p id={`${id}-error`} className="text-error text-sm">
          Enter a price from $0.50 to $999,999.99 (up to two decimals), or leave
          it blank.
        </p>
      ) : null}
    </div>
  );
}
