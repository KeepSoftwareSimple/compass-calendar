import {
  type AdminPutBookingPageInput,
  BOOKING_MAX_GUEST_QUESTIONS,
  type BookingGuestQuestionKind,
  type BookingMeetingTypeQuestion,
  BookingMeetingTypeQuestionsSchema,
  resolveBookingMeetingTypes,
} from "@core/types/booking.contracts";

type MeetingTypesForm = Pick<
  AdminPutBookingPageInput,
  "durationMinutes" | "meetingTypes"
>;

const randomIdSuffix = (): string =>
  Math.random().toString(36).slice(2, 8).padEnd(6, "0");

/** Ids are made once and never change, so saved answers keep their place. */
export const newGuestQuestionId = (
  taken: readonly string[],
  suffix: () => string = randomIdSuffix,
): string => {
  for (;;) {
    const id = `q-${suffix()}`;
    if (!taken.includes(id)) return id;
  }
};

const withTypeQuestions = (
  form: MeetingTypesForm,
  typeIndex: number,
  update: (
    questions: readonly BookingMeetingTypeQuestion[],
  ) => BookingMeetingTypeQuestion[],
): Partial<AdminPutBookingPageInput> => {
  const meetingTypes = resolveBookingMeetingTypes(form).map((type, i) => {
    if (i !== typeIndex) return type;
    const questions = update(type.questions ?? []);
    const { questions: _old, ...rest } = type;
    return questions.length > 0 ? { ...rest, questions } : rest;
  });
  // `durationMinutes` always mirrors type #1, as in the meeting type editor.
  return {
    durationMinutes: meetingTypes[0]?.durationMinutes ?? form.durationMinutes,
    meetingTypes,
  };
};

export const canAddGuestQuestion = (
  questions: readonly BookingMeetingTypeQuestion[] | undefined,
): boolean => (questions?.length ?? 0) < BOOKING_MAX_GUEST_QUESTIONS;

export const addGuestQuestion = (
  form: MeetingTypesForm,
  typeIndex: number,
  makeId: (taken: readonly string[]) => string = newGuestQuestionId,
): { patch: Partial<AdminPutBookingPageInput>; id: string } | null => {
  const type = resolveBookingMeetingTypes(form)[typeIndex];
  if (!type || !canAddGuestQuestion(type.questions)) return null;
  const id = makeId((type.questions ?? []).map((question) => question.id));
  return {
    id,
    patch: withTypeQuestions(form, typeIndex, (questions) => [
      ...questions,
      { id, label: "", kind: "short", required: false },
    ]),
  };
};

export const removeGuestQuestion = (
  form: MeetingTypesForm,
  typeIndex: number,
  questionId: string,
): Partial<AdminPutBookingPageInput> =>
  withTypeQuestions(form, typeIndex, (questions) =>
    questions.filter((question) => question.id !== questionId),
  );

/** A kind change drops choices from text questions so the save stays valid. */
export const updateGuestQuestion = (
  form: MeetingTypesForm,
  typeIndex: number,
  questionId: string,
  patch: Partial<Omit<BookingMeetingTypeQuestion, "id">>,
): Partial<AdminPutBookingPageInput> =>
  withTypeQuestions(form, typeIndex, (questions) =>
    questions.map((question) => {
      if (question.id !== questionId) return question;
      const next = { ...question, ...patch };
      if (next.kind !== "choice") {
        const { options: _options, ...text } = next;
        return text;
      }
      return { ...next, options: next.options ?? [] };
    }),
  );

/** Choices typed one per line; blank lines are dropped. */
export const parseGuestQuestionChoices = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

export const GUEST_QUESTION_KIND_LABELS: Record<
  BookingGuestQuestionKind,
  string
> = {
  short: "Short answer",
  long: "Paragraph",
  choice: "Multiple choice",
};

/** The first problem with any type's questions, worded for the save error. */
export const guestQuestionsError = (form: MeetingTypesForm): string | null => {
  for (const type of resolveBookingMeetingTypes(form)) {
    const parsed = BookingMeetingTypeQuestionsSchema.safeParse(
      type.questions ?? [],
    );
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Check this question";
      return `Guest questions: ${message}.`;
    }
  }
  return null;
};
