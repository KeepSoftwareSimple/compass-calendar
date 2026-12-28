import { useEffect, useId, useState } from "react";
import {
  BOOKING_CANCELLATION_POLICY_MAX_LENGTH,
  type BookingMeetingType,
} from "@core/types/booking.contracts";
import { BOOKING_TEXTAREA_CLASS_NAME } from "@web/booking/booking-form.styles";

export function MeetCancellationPolicyField({
  type,
  onChange,
  onInvalidChange,
}: {
  type: BookingMeetingType;
  onChange: (policy: BookingMeetingType["cancellationPolicy"]) => void;
  onInvalidChange: (id: string, invalid: boolean) => void;
}) {
  const id = useId();
  const [raw, setRaw] = useState<string | null>(null);
  const value = raw ?? type.cancellationPolicy ?? "";
  const tooLong = value.trim().length > BOOKING_CANCELLATION_POLICY_MAX_LENGTH;
  useEffect(() => () => onInvalidChange(id, false), [id, onInvalidChange]);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm text-text">
        Cancellation policy
      </label>
      <textarea
        id={id}
        aria-label={`${type.label || "Meeting"} cancellation policy`}
        rows={2}
        className={BOOKING_TEXTAREA_CLASS_NAME}
        placeholder="Full refund if you cancel 24 hours ahead."
        value={value}
        aria-invalid={tooLong || undefined}
        aria-describedby={tooLong ? `${id}-error` : undefined}
        onChange={(event) => {
          const next = event.currentTarget.value;
          setRaw(next);
          const invalid =
            next.trim().length > BOOKING_CANCELLATION_POLICY_MAX_LENGTH;
          onInvalidChange(id, invalid);
          if (!invalid) onChange(next.trim() || undefined);
        }}
        onBlur={() => {
          if (!tooLong) setRaw(null);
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
