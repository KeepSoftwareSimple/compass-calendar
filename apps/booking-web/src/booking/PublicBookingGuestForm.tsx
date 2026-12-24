import { guestNotesLabel } from "@booking-web/booking/guest-question";
import { PublicBookingGuestQuestionField } from "@booking-web/booking/PublicBookingGuestQuestionField";
import {
  trackBookingSubmitAttempted,
  trackBookingSubmitFailed,
} from "@booking-web/telemetry/guest-booking-funnel";
import { type FormEvent, useRef, useState } from "react";
import { resolveGuestAnswers } from "@core/booking/guest-answers";
import {
  type BookingMeetingTypeQuestion,
  GUEST_EMAIL_MAX_LENGTH,
  GUEST_NAME_MAX_LENGTH,
  GUEST_NOTES_MAX_LENGTH,
  isGuestEmail,
} from "@core/types/booking.contracts";
import { BusyLabel } from "@web/components/InlineSpinner/BusyLabel";

export interface PublicBookingGuestDetails {
  guestName: string;
  guestEmail: string;
  notes: string;
  /** Answers to the meeting type's questions, by question id. */
  answers: Record<string, string>;
}

export interface PublicBookingGuestFormValues
  extends PublicBookingGuestDetails {
  guestTimeZone: string;
}

interface PublicBookingGuestFormProps {
  disabled: boolean;
  submitDisabled: boolean;
  showHeading?: boolean;
  durationMinutes: number;
  guestTimeZone: string;
  guestQuestion?: string | null;
  priceLabel?: string;
  cancellationPolicy?: string;
  questions?: readonly BookingMeetingTypeQuestion[];
  values: PublicBookingGuestDetails;
  onChange: (values: PublicBookingGuestDetails) => void;
  onSubmit: (values: PublicBookingGuestFormValues) => void;
}

interface GuestFieldErrors {
  guestName?: string;
  guestEmail?: string;
  notes?: string;
  question?: { id: string; message: string };
}

type QuestionFieldElement = HTMLInputElement &
  HTMLTextAreaElement &
  HTMLSelectElement;

const validateGuestFields = (
  values: PublicBookingGuestDetails,
): GuestFieldErrors => {
  const errors: GuestFieldErrors = {};
  const name = values.guestName.trim();
  const email = values.guestEmail.trim();
  if (!name) {
    errors.guestName = "Enter your name.";
  } else if (name.length > GUEST_NAME_MAX_LENGTH) {
    errors.guestName = `Enter a name of ${GUEST_NAME_MAX_LENGTH} characters or fewer.`;
  }
  if (email.length > GUEST_EMAIL_MAX_LENGTH) {
    errors.guestEmail = `Enter an email address of ${GUEST_EMAIL_MAX_LENGTH} characters or fewer.`;
  } else if (!isGuestEmail(email)) {
    errors.guestEmail = "Enter a valid email address.";
  }
  if (values.notes.trim().length > GUEST_NOTES_MAX_LENGTH) {
    errors.notes = `Use ${GUEST_NOTES_MAX_LENGTH} characters or fewer.`;
  }
  return errors;
};

const INVALID_FIELD_CLASS_NAME = "c-field border-error";

export function PublicBookingGuestForm({
  disabled,
  submitDisabled,
  showHeading = true,
  durationMinutes,
  guestTimeZone,
  guestQuestion,
  priceLabel,
  cancellationPolicy,
  questions = [],
  values,
  onChange,
  onSubmit,
}: PublicBookingGuestFormProps) {
  const [errors, setErrors] = useState<GuestFieldErrors>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const questionRefs = useRef(new Map<string, QuestionFieldElement>());

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || submitDisabled) {
      return;
    }
    trackBookingSubmitAttempted({ duration_minutes: durationMinutes });
    // Validate the trimmed values: a whitespace-only name must be an inline
    // field error here, not a schema throw dressed up as a server failure.
    const nextErrors = validateGuestFields(values);
    const answers = resolveGuestAnswers(
      questions,
      questions.map((question) => ({
        questionId: question.id,
        value: values.answers[question.id] ?? "",
      })),
    );
    if (!answers.ok) {
      nextErrors.question = {
        id: answers.questionId,
        message: `${answers.message}.`,
      };
    }
    setErrors(nextErrors);
    if (
      nextErrors.guestName ||
      nextErrors.guestEmail ||
      nextErrors.question ||
      nextErrors.notes
    ) {
      trackBookingSubmitFailed("validation", {
        duration_minutes: durationMinutes,
      });
      if (nextErrors.guestName) {
        nameRef.current?.focus();
        return;
      }
      if (nextErrors.guestEmail) {
        emailRef.current?.focus();
        return;
      }
      if (nextErrors.question) {
        questionRefs.current.get(nextErrors.question.id)?.focus();
        return;
      }
      notesRef.current?.focus();
      return;
    }
    onSubmit({
      guestName: values.guestName.trim(),
      guestEmail: values.guestEmail.trim(),
      notes: values.notes.trim(),
      answers: Object.fromEntries(
        questions.map((question) => [
          question.id,
          values.answers[question.id] ?? "",
        ]),
      ),
      guestTimeZone,
    });
  };

  return (
    <form
      aria-labelledby="booking-form-heading"
      className="flex flex-col gap-4"
      noValidate
      onSubmit={handleSubmit}
    >
      {showHeading ? (
        <h2
          id="booking-form-heading"
          className="font-medium text-base text-text"
        >
          Your details
        </h2>
      ) : null}
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-text-muted">Name</span>
        <input
          ref={nameRef}
          required
          type="text"
          autoComplete="name"
          value={values.guestName}
          disabled={disabled}
          aria-invalid={errors.guestName ? true : undefined}
          aria-describedby={
            errors.guestName ? "booking-guest-name-error" : undefined
          }
          onChange={(event) => {
            onChange({ ...values, guestName: event.target.value });
            setErrors((current) => ({ ...current, guestName: undefined }));
          }}
          className={errors.guestName ? INVALID_FIELD_CLASS_NAME : "c-field"}
        />
        {errors.guestName ? (
          <span
            id="booking-guest-name-error"
            role="alert"
            className="text-error text-xs"
          >
            {errors.guestName}
          </span>
        ) : null}
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-text-muted">Email</span>
        <input
          ref={emailRef}
          required
          type="email"
          autoComplete="email"
          value={values.guestEmail}
          disabled={disabled}
          aria-invalid={errors.guestEmail ? true : undefined}
          aria-describedby={
            errors.guestEmail ? "booking-guest-email-error" : undefined
          }
          onChange={(event) => {
            onChange({ ...values, guestEmail: event.target.value });
            setErrors((current) => ({ ...current, guestEmail: undefined }));
          }}
          className={errors.guestEmail ? INVALID_FIELD_CLASS_NAME : "c-field"}
        />
        {errors.guestEmail ? (
          <span
            id="booking-guest-email-error"
            role="alert"
            className="text-error text-xs"
          >
            {errors.guestEmail}
          </span>
        ) : null}
      </label>
      {questions.map((question) => (
        <PublicBookingGuestQuestionField
          key={question.id}
          question={question}
          value={values.answers[question.id] ?? ""}
          error={
            errors.question?.id === question.id
              ? errors.question.message
              : undefined
          }
          disabled={disabled}
          fieldRef={(element) => {
            if (element) questionRefs.current.set(question.id, element);
            else questionRefs.current.delete(question.id);
          }}
          onChange={(value) => {
            onChange({
              ...values,
              answers: { ...values.answers, [question.id]: value },
            });
            setErrors((current) =>
              current.question?.id === question.id
                ? { ...current, question: undefined }
                : current,
            );
          }}
        />
      ))}
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-text-muted">
          {guestNotesLabel(guestQuestion)} (optional)
        </span>
        <textarea
          ref={notesRef}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={
            errors.notes ? "booking-guest-notes-error" : undefined
          }
          rows={3}
          value={values.notes}
          disabled={disabled}
          onChange={(event) => {
            onChange({ ...values, notes: event.target.value });
            setErrors((current) => ({ ...current, notes: undefined }));
          }}
          className={errors.notes ? INVALID_FIELD_CLASS_NAME : "c-field"}
        />
        {errors.notes ? (
          <span
            id="booking-guest-notes-error"
            role="alert"
            className="text-error text-xs"
          >
            {errors.notes}
          </span>
        ) : null}
      </label>
      {priceLabel ? (
        <div className="flex flex-col gap-1 text-sm text-text-muted">
          {cancellationPolicy ? (
            <p>
              <span className="font-medium text-text">
                Cancellation policy:
              </span>{" "}
              {cancellationPolicy}
            </p>
          ) : null}
          <p>
            Stripe handles payment. Your meeting is confirmed after payment.
            {cancellationPolicy
              ? null
              : " Contact the host about refunds if you cancel."}
          </p>
        </div>
      ) : null}
      <button
        type="submit"
        disabled={disabled || submitDisabled}
        aria-busy={disabled || undefined}
        className="c-button c-button-primary"
      >
        <BusyLabel busy={disabled}>
          {priceLabel
            ? disabled
              ? "Opening Stripe…"
              : `Pay ${priceLabel} with Stripe`
            : disabled
              ? "Confirming..."
              : "Confirm meeting"}
        </BusyLabel>
      </button>
    </form>
  );
}
