import { Minus } from "@phosphor-icons/react/dist/csr/Minus";
import { type BookingTimeOff } from "@core/types/booking.contracts";
import {
  BOOKING_SECONDARY_BUTTON_CLASS_NAME,
  BOOKING_TEXT_INPUT_CLASS_NAME,
} from "@web/booking/booking-form.styles";
import {
  addTimeOff,
  canAddTimeOff,
  removeTimeOff,
  todayInTimeZone,
  updateTimeOff,
} from "@web/booking/booking-time-off";
import IconButton from "@web/components/IconButton/IconButton";

interface BookingTimeOffFieldProps {
  value: BookingTimeOff;
  timeZone: string;
  onChange: (value: BookingTimeOff) => void;
}

/**
 * Days off: each row is a first and last day, inclusive, in the page's time
 * zone. Nobody can book those days.
 */
export function BookingTimeOffField({
  value,
  timeZone,
  onChange,
}: BookingTimeOffFieldProps) {
  const today = todayInTimeZone(timeZone);

  return (
    <fieldset
      aria-describedby="booking-time-off-hint"
      className="flex flex-col gap-2"
    >
      <legend className="mb-1 text-sm text-text">Time off</legend>
      <p className="text-sm text-text-muted" id="booking-time-off-hint">
        Days you're away. Nobody can book them.
      </p>
      {value.map((range, index) => (
        <div
          className="grid grid-cols-[1fr_auto_1fr_2rem] items-center gap-2"
          // biome-ignore lint/suspicious/noArrayIndexKey: inputs are controlled; a date key would remount the row while the host types
          key={index}
        >
          <input
            aria-label={`Time off ${index + 1} first day`}
            className={BOOKING_TEXT_INPUT_CLASS_NAME}
            onChange={(event) =>
              onChange(
                updateTimeOff(value, index, "start", event.target.value, today),
              )
            }
            type="date"
            value={range.start}
          />
          <span className="text-sm text-text">to</span>
          <input
            aria-label={`Time off ${index + 1} last day`}
            className={BOOKING_TEXT_INPUT_CLASS_NAME}
            min={range.start}
            onChange={(event) =>
              onChange(
                updateTimeOff(value, index, "end", event.target.value, today),
              )
            }
            type="date"
            value={range.end}
          />
          <div className="flex w-8 justify-center">
            <IconButton
              aria-label={`Remove time off ${index + 1}`}
              className="size-8 text-text"
              onClick={() => onChange(removeTimeOff(value, index, today))}
              size="small"
            >
              <Minus aria-hidden="true" size={16} />
            </IconButton>
          </div>
        </div>
      ))}
      <button
        className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
        disabled={!canAddTimeOff(value, today)}
        onClick={() => onChange(addTimeOff(value, today))}
        type="button"
      >
        Add time off
      </button>
    </fieldset>
  );
}
