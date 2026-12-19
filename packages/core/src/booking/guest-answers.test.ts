import { resolveGuestAnswers } from "@core/booking/guest-answers";
import {
  type BookingMeetingTypeQuestion,
  BookingMeetingTypeQuestionSchema,
  BookingMeetingTypeSchema,
} from "@core/types/booking.contracts";
import { describe, expect, it } from "bun:test";

const questions: BookingMeetingTypeQuestion[] = [
  { id: "company", label: "Company", kind: "short", required: true },
  { id: "goals", label: "What are your goals?", kind: "long", required: false },
  {
    id: "plan",
    label: "Plan",
    kind: "choice",
    required: false,
    options: ["Starter", "Pro"],
  },
];

describe("resolveGuestAnswers", () => {
  it("saves each answer with its question, in the host's order", () => {
    expect(
      resolveGuestAnswers(questions, [
        { questionId: "plan", value: "Pro" },
        { questionId: "company", value: "  Acme\n Inc " },
        { questionId: "goals", value: "Line one\r\nLine two" },
      ]),
    ).toEqual({
      ok: true,
      answers: [
        { question: "Company", answer: "Acme Inc" },
        { question: "What are your goals?", answer: "Line one\nLine two" },
        { question: "Plan", answer: "Pro" },
      ],
    });
  });

  it("skips blank optional answers and unknown questions", () => {
    expect(
      resolveGuestAnswers(questions, [
        { questionId: "company", value: "Acme" },
        { questionId: "goals", value: "   " },
        { questionId: "nope", value: "ignored" },
      ]),
    ).toEqual({ ok: true, answers: [{ question: "Company", answer: "Acme" }] });
  });

  it("rejects a missing required answer", () => {
    expect(resolveGuestAnswers(questions, [])).toEqual({
      ok: false,
      questionId: "company",
      message: "Answer this question",
    });
  });

  it("rejects a choice the host didn't offer", () => {
    expect(
      resolveGuestAnswers(questions, [
        { questionId: "company", value: "Acme" },
        { questionId: "plan", value: "Enterprise" },
      ]),
    ).toMatchObject({ ok: false, questionId: "plan" });
  });

  it("rejects a short answer that is too long", () => {
    expect(
      resolveGuestAnswers(questions, [
        { questionId: "company", value: "x".repeat(201) },
      ]),
    ).toMatchObject({ ok: false, questionId: "company" });
  });

  it("drops control characters", () => {
    expect(
      resolveGuestAnswers(questions, [
        { questionId: "company", value: "Ac\u0000me\u0007" },
      ]),
    ).toEqual({ ok: true, answers: [{ question: "Company", answer: "Acme" }] });
  });
});

describe("BookingMeetingTypeQuestionSchema", () => {
  it("needs two different choices for a multiple choice question", () => {
    expect(
      BookingMeetingTypeQuestionSchema.safeParse({
        id: "q",
        label: "Pick",
        kind: "choice",
        required: true,
        options: ["A"],
      }).success,
    ).toBe(false);
    expect(
      BookingMeetingTypeQuestionSchema.safeParse({
        id: "q",
        label: "Pick",
        kind: "choice",
        required: true,
        options: ["A", "A"],
      }).success,
    ).toBe(false);
  });

  it("rejects choices on a text question", () => {
    expect(
      BookingMeetingTypeQuestionSchema.safeParse({
        id: "q",
        label: "Name",
        kind: "short",
        required: false,
        options: ["A", "B"],
      }).success,
    ).toBe(false);
  });

  it("allows at most five questions on a meeting type", () => {
    const question = (id: string) => ({
      id,
      label: id,
      kind: "short",
      required: false,
    });
    expect(
      BookingMeetingTypeSchema.safeParse({
        id: "default",
        label: "Intro",
        durationMinutes: 30,
        questions: ["a", "b", "c", "d", "e", "f"].map(question),
      }).success,
    ).toBe(false);
  });
});
