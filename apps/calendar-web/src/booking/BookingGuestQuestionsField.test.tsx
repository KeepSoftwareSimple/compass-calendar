import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { type AdminPutBookingPageInput } from "@core/types/booking.contracts";
import { BookingGuestQuestionsField } from "@web/booking/BookingGuestQuestionsField";
import { guestQuestionsError } from "@web/booking/booking-guest-questions.util";
import { describe, expect, it } from "bun:test";

type Form = Pick<AdminPutBookingPageInput, "durationMinutes" | "meetingTypes">;

let latest: Form | null = null;

function Harness({ initial }: { initial: Form }) {
  const [form, setForm] = useState<Form>(initial);
  latest = form;
  return (
    <BookingGuestQuestionsField
      form={form}
      invalid={false}
      onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
    />
  );
}

describe("BookingGuestQuestionsField", () => {
  it("adds a required multiple choice question to the meeting type", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness initial={{ durationMinutes: 30 }} />);

    await user.click(screen.getByRole("button", { name: "Add question" }));
    const question = screen.getByRole("textbox", { name: "Question 1" });
    expect(question).toHaveFocus();
    await user.type(question, "Which package?");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Question 1 answer type" }),
      "choice",
    );
    await user.type(
      screen.getByLabelText("Choices, one per line"),
      "Starter{Enter}{Enter}Pro",
    );
    await user.click(screen.getByRole("checkbox", { name: "Required" }));

    const [type] = latest?.meetingTypes ?? [];
    expect(type?.questions).toEqual([
      {
        id: expect.stringMatching(/^q-/),
        label: "Which package?",
        kind: "choice",
        required: true,
        options: ["Starter", "Pro"],
      },
    ]);
    expect(latest && guestQuestionsError(latest)).toBeNull();
  });

  it("drops choices when a question goes back to text, and removes it", async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <Harness
        initial={{
          durationMinutes: 30,
          meetingTypes: [
            {
              id: "default",
              label: "Intro",
              durationMinutes: 30,
              questions: [
                {
                  id: "q-1",
                  label: "Plan",
                  kind: "choice",
                  required: false,
                  options: ["A", "B"],
                },
              ],
            },
          ],
        }}
      />,
    );

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Question 1 answer type" }),
      "long",
    );
    expect(latest?.meetingTypes?.[0]?.questions?.[0]).toEqual({
      id: "q-1",
      label: "Plan",
      kind: "long",
      required: false,
    });

    await user.click(screen.getByRole("button", { name: "Remove Question 1" }));
    expect(latest?.meetingTypes?.[0]?.questions).toBeUndefined();
  });

  it("groups questions by meeting type when there are several", () => {
    render(
      <Harness
        initial={{
          durationMinutes: 30,
          meetingTypes: [
            { id: "default", label: "Intro", durationMinutes: 30 },
            { id: "type-2", label: "Coaching", durationMinutes: 60 },
          ],
        }}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Add question for Coaching" }),
    ).toBeInTheDocument();
  });

  it("explains an unfinished question on save", () => {
    expect(
      guestQuestionsError({
        durationMinutes: 30,
        meetingTypes: [
          {
            id: "default",
            label: "Intro",
            durationMinutes: 30,
            questions: [
              { id: "q-1", label: "", kind: "short", required: false },
            ],
          },
        ],
      }),
    ).toBe("Guest questions: Add a question.");
  });
});
