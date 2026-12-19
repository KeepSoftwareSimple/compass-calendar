import { type Ref } from "react";
import { guestAnswerMaxLength } from "@core/booking/guest-answers";
import { type BookingMeetingTypeQuestion } from "@core/types/booking.contracts";

interface PublicBookingGuestQuestionFieldProps {
  question: BookingMeetingTypeQuestion;
  value: string;
  error?: string;
  disabled: boolean;
  fieldRef?: Ref<HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement>;
  onChange: (value: string) => void;
}

/** One of the host's extra questions on the guest form. */
export function PublicBookingGuestQuestionField({
  question,
  value,
  error,
  disabled,
  fieldRef,
  onChange,
}: PublicBookingGuestQuestionFieldProps) {
  const fieldId = `booking-question-${question.id}`;
  const errorId = `${fieldId}-error`;
  const shared = {
    id: fieldId,
    ref: fieldRef,
    value,
    disabled,
    required: question.required,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errorId : undefined,
    className: error ? "c-field border-error" : "c-field",
  };

  return (
    <div className="flex flex-col gap-1 text-sm">
      <label className="text-text-muted" htmlFor={fieldId}>
        {question.label}
        {question.required ? "" : " (optional)"}
      </label>
      {question.kind === "choice" ? (
        <select {...shared} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose one</option>
          {(question.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : question.kind === "long" ? (
        <textarea
          {...shared}
          rows={3}
          maxLength={guestAnswerMaxLength(question)}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          type="text"
          maxLength={guestAnswerMaxLength(question)}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {error ? (
        <span id={errorId} role="alert" className="text-error text-xs">
          {error}
        </span>
      ) : null}
    </div>
  );
}
