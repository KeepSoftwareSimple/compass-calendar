import { useLayoutEffect, useRef, useState } from "react";
import {
  type AdminPutBookingPageInput,
  resolveBookingMeetingTypes,
} from "@core/types/booking.contracts";
import { BookingGuestQuestionRow } from "@web/booking/BookingGuestQuestionRow";
import {
  addGuestQuestion,
  canAddGuestQuestion,
  removeGuestQuestion,
  updateGuestQuestion,
} from "@web/booking/booking-guest-questions.util";
import { bookingFieldAttrs } from "@web/booking/booking-sequence.fields";

const HINT_ID = "booking-guest-questions-hint";

interface BookingGuestQuestionsFieldProps {
  form: Pick<AdminPutBookingPageInput, "durationMinutes" | "meetingTypes">;
  invalid: boolean;
  onChange: (patch: Partial<AdminPutBookingPageInput>) => void;
}

/** Up to five extra questions per meeting type, answered at booking. */
export function BookingGuestQuestionsField({
  form,
  invalid,
  onChange,
}: BookingGuestQuestionsFieldProps) {
  const types = resolveBookingMeetingTypes(form);
  const grouped = types.length > 1;
  const rootRef = useRef<HTMLDivElement>(null);
  const [focusQuestionId, setFocusQuestionId] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!focusQuestionId) return;
    setFocusQuestionId(null);
    rootRef.current
      ?.querySelector<HTMLElement>(
        `[data-question-id="${CSS.escape(focusQuestionId)}"] input`,
      )
      ?.focus();
  }, [focusQuestionId]);

  return (
    <div {...bookingFieldAttrs("guest-questions")} ref={rootRef}>
      <span className="mb-1 block text-sm text-text">
        More questions for guests
      </span>
      <p className="mb-2 text-sm text-text-muted" id={HINT_ID}>
        Guests answer these when they book. Only you see the answers, in the
        calendar event and your booking email.
      </p>
      <div aria-describedby={HINT_ID} className="flex flex-col gap-3">
        {types.map((type, typeIndex) => {
          const questions = type.questions ?? [];
          const typeName = type.label.trim() || `meeting type ${typeIndex + 1}`;
          return (
            <section
              aria-label={grouped ? `Questions for ${typeName}` : undefined}
              className="flex flex-col gap-2"
              key={type.id}
            >
              {grouped ? (
                <h4 className="text-sm text-text-muted">{typeName}</h4>
              ) : null}
              {questions.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {questions.map((question, index) => (
                    <BookingGuestQuestionRow
                      key={question.id}
                      invalid={invalid}
                      name={
                        grouped
                          ? `Question ${index + 1} for ${typeName}`
                          : `Question ${index + 1}`
                      }
                      onChange={(patch) =>
                        onChange(
                          updateGuestQuestion(
                            form,
                            typeIndex,
                            question.id,
                            patch,
                          ),
                        )
                      }
                      onRemove={() =>
                        onChange(
                          removeGuestQuestion(form, typeIndex, question.id),
                        )
                      }
                      question={question}
                    />
                  ))}
                </ul>
              ) : null}
              {canAddGuestQuestion(questions) ? (
                <button
                  className="c-focus-ring self-start rounded text-sm text-text-muted underline hover:text-text"
                  onClick={() => {
                    const next = addGuestQuestion(form, typeIndex);
                    if (!next) return;
                    onChange(next.patch);
                    setFocusQuestionId(next.id);
                  }}
                  type="button"
                >
                  {grouped ? `Add question for ${typeName}` : "Add question"}
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
