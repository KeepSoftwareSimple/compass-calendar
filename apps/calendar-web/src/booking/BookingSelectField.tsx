import { BookingFieldLabel } from "@web/booking/BookingFieldLabel";
import { BOOKING_SELECT_CLASS_NAME } from "@web/booking/booking-form.styles";
import {
  type BookingField,
  bookingFieldAttrs,
} from "@web/booking/booking-sequence.fields";

interface BookingSelectFieldProps {
  field: BookingField;
  id: string;
  label: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

/** A labelled native `<select>` for a fixed set of booking choices. */
export function BookingSelectField({
  field,
  id,
  label,
  options,
  value,
  onChange,
}: BookingSelectFieldProps) {
  return (
    <div>
      <BookingFieldLabel htmlFor={id}>{label}</BookingFieldLabel>
      <select
        {...bookingFieldAttrs(field)}
        className={BOOKING_SELECT_CLASS_NAME}
        id={id}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
