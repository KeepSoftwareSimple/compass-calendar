import {
  BOOKING_GUEST_QUESTION_OPTION_MAX_LENGTH,
  BOOKING_LONG_ANSWER_MAX_LENGTH,
  BOOKING_SHORT_ANSWER_MAX_LENGTH,
  type BookingGuestAnswerInput,
  type BookingGuestAnswers,
  type BookingMeetingTypeQuestion,
} from "@core/types/booking.contracts";

export type GuestAnswersResult =
  | { ok: true; answers: BookingGuestAnswers }
  | { ok: false; questionId: string; message: string };

// Control characters other than tab and newline never belong in an answer.
// biome-ignore lint/suspicious/noControlCharactersInRegex: stripping them is the point
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B-\u001F\u007F]/g;

export const guestAnswerMaxLength = (
  question: Pick<BookingMeetingTypeQuestion, "kind">,
): number => {
  switch (question.kind) {
    case "short":
      return BOOKING_SHORT_ANSWER_MAX_LENGTH;
    case "long":
      return BOOKING_LONG_ANSWER_MAX_LENGTH;
    default:
      return BOOKING_GUEST_QUESTION_OPTION_MAX_LENGTH;
  }
};

/** Trims, drops control characters, and keeps line breaks only in long answers. */
export const normalizeGuestAnswer = (
  question: Pick<BookingMeetingTypeQuestion, "kind">,
  raw: string,
): string => {
  const cleaned = raw.replace(CONTROL_CHARACTERS, "").trim();
  return question.kind === "long"
    ? cleaned.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n")
    : cleaned.replace(/\s+/g, " ");
};

/**
 * Checks a guest's answers against the meeting type's questions and returns
 * what gets saved: each answered question's wording with its answer, in the
 * host's order. Answers to questions the type doesn't ask are dropped.
 */
export const resolveGuestAnswers = (
  questions: readonly BookingMeetingTypeQuestion[],
  inputs: readonly BookingGuestAnswerInput[],
): GuestAnswersResult => {
  const valueById = new Map(
    inputs.map((input) => [input.questionId, input.value]),
  );
  const answers: { question: string; answer: string }[] = [];
  for (const question of questions) {
    const value = normalizeGuestAnswer(
      question,
      valueById.get(question.id) ?? "",
    );
    if (value === "") {
      if (question.required) {
        return {
          ok: false,
          questionId: question.id,
          message: "Answer this question",
        };
      }
      continue;
    }
    const max = guestAnswerMaxLength(question);
    if (value.length > max) {
      return {
        ok: false,
        questionId: question.id,
        message: `Use ${max} characters or fewer`,
      };
    }
    if (
      question.kind === "choice" &&
      !(question.options ?? []).includes(value)
    ) {
      return {
        ok: false,
        questionId: question.id,
        message: "Pick one of the choices",
      };
    }
    answers.push({ question: question.label, answer: value });
  }
  return { ok: true, answers };
};
