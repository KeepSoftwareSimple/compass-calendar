import { useState } from "react";
import {
  BOOKING_GUEST_QUESTION_MAX_LENGTH,
  type BookingGuestQuestionKind,
  BookingGuestQuestionKindSchema,
  type BookingMeetingTypeQuestion,
} from "@core/types/booking.contracts";
import { BookingCheckboxRow } from "@web/booking/BookingCheckboxRow";
import {
  BOOKING_SELECT_CLASS_NAME,
  BOOKING_TEXT_INPUT_CLASS_NAME,
  BOOKING_TEXTAREA_CLASS_NAME,
} from "@web/booking/booking-form.styles";
import {
  GUEST_QUESTION_KIND_LABELS,
  parseGuestQuestionChoices,
} from "@web/booking/booking-guest-questions.util";

interface BookingGuestQuestionRowProps {
  question: BookingMeetingTypeQuestion;
  /** "Question 2" or "Question 2 for Intro call", for screen readers. */
  name: string;
  invalid: boolean;
  onChange: (patch: Partial<Omit<BookingMeetingTypeQuestion, "id">>) => void;
  onRemove: () => void;
}

/** One extra question: its wording, answer kind, required, and choices. */
export function BookingGuestQuestionRow({
  question,
  name,
  invalid,
  onChange,
  onRemove,
}: BookingGuestQuestionRowProps) {
  // The typed text stays local so a blank line can sit mid-edit; the form
  // only ever holds the cleaned list.
  const [choicesText, setChoicesText] = useState(
    (question.options ?? []).join("\n"),
  );
  const choicesId = `booking-guest-question-${question.id}-choices`;

  return (
    <li
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-question-id={question.id}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_9rem] gap-2">
        <input
          aria-invalid={(invalid && question.label.trim() === "") || undefined}
          aria-label={name}
          className={`${BOOKING_TEXT_INPUT_CLASS_NAME} w-full min-w-0`}
          maxLength={BOOKING_GUEST_QUESTION_MAX_LENGTH}
          onChange={(event) => onChange({ label: event.target.value })}
          placeholder="For example: What would you like to cover?"
          type="text"
          value={question.label}
        />
        <select
          aria-label={`${name} answer type`}
          className={BOOKING_SELECT_CLASS_NAME}
          onChange={(event) =>
            onChange({
              kind: event.target.value as BookingGuestQuestionKind,
              ...(event.target.value === "choice"
                ? { options: parseGuestQuestionChoices(choicesText) }
                : {}),
            })
          }
          value={question.kind}
        >
          {BookingGuestQuestionKindSchema.options.map((kind) => (
            <option key={kind} value={kind}>
              {GUEST_QUESTION_KIND_LABELS[kind]}
            </option>
          ))}
        </select>
      </div>
      {question.kind === "choice" ? (
        <div>
          <label className="mb-1 block text-sm text-text" htmlFor={choicesId}>
            Choices, one per line
          </label>
          <textarea
            aria-invalid={
              (invalid && (question.options ?? []).length < 2) || undefined
            }
            className={BOOKING_TEXTAREA_CLASS_NAME}
            id={choicesId}
            onChange={(event) => {
              setChoicesText(event.target.value);
              onChange({
                options: parseGuestQuestionChoices(event.target.value),
              });
            }}
            rows={3}
            value={choicesText}
          />
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <BookingCheckboxRow
          checked={question.required}
          onChange={(required) => onChange({ required })}
        >
          Required
        </BookingCheckboxRow>
        <button
          aria-label={`Remove ${name}`}
          className="c-focus-ring rounded text-sm text-text-muted underline hover:text-text"
          onClick={onRemove}
          type="button"
        >
          Remove
        </button>
      </div>
    </li>
  );
}
