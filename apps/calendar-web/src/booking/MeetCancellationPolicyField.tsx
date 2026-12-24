import { useId, useState } from "react";
import {
  BOOKING_CANCELLATION_POLICY_MAX_LENGTH,
  type BookingMeetingType,
} from "@core/types/booking.contracts";
import { BOOKING_TEXT_INPUT_CLASS_NAME } from "@web/booking/booking-form.styles";

export function MeetCancellationPolicyField({
  type,
  onChange,
}: {
  type: BookingMeetingType;
  onChange: (policy: BookingMeetingType["cancellationPolicy"]) => void;
}) {
  const id = useId();
  const [raw, setRaw] = useState<string | null>(null);
  const value = raw ?? type.cancellationPolicy ?? "";
  const tooLong = value.trim().length > BOOKING_CANCELLATION_POLICY_MAX_LENGTH;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm text-text">
        {type.label || "Meeting"} cancellation policy
      </label>
      <textarea
        id={id}
        rows={2}
        className={BOOKING_TEXT_INPUT_CLASS_NAME}
        placeholder="Full refund if you cancel 24 hours ahead."
        value={value}
        aria-invalid={tooLong || undefined}
        aria-describedby={tooLong ? `${id}-error` : undefined}
        onChange={(event) => setRaw(event.currentTarget.value)}
        onBlur={() => {
          if (tooLong) return;
          onChange(value.trim() || undefined);
          setRaw(null);
        }}
      />
      {tooLong ? (
        <p id={`${id}-error`} className="text-error text-sm">
          Use {BOOKING_CANCELLATION_POLICY_MAX_LENGTH} characters or fewer.
        </p>
      ) : (
        <p className="text-sm text-text-muted">
          Guests see this before they pay.
        </p>
      )}
    </div>
  );
}
