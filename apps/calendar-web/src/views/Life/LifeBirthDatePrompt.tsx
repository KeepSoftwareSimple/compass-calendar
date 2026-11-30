import { type FormEvent, type Ref, useId, useState } from "react";
import { getRandomBirthDate } from "@core/life/life-math";
import dayjs from "@core/util/date/dayjs";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import {
  formatLifeBirthDatePreview,
  LIFE_BIRTH_DATE_MIN,
  parseLifeBirthDateInput,
} from "@web/views/Life/parseLifeBirthDateInput.util";

interface Props {
  inputRef: Ref<HTMLInputElement>;
  today: Date;
  onSubmit: (date: Date) => void;
}

/** The typed birth date, or why it cannot be used. */
function readBirthDate(text: string, today: Date): Date | string {
  const parsed = parseLifeBirthDateInput(text, {
    today: dayjs(today),
    minDate: LIFE_BIRTH_DATE_MIN,
    maxDate: today,
  });
  if (parsed.kind === "date") return parsed.date;
  // No day picker here, so a bare year means January 1 of that year.
  if (parsed.kind === "year") return new Date(parsed.year, 0, 1);
  if (parsed.kind === "invalid") return parsed.message;
  return "Enter your birth date";
}

export function LifeBirthDatePrompt({ inputRef, today, onSubmit }: Props) {
  const id = useId();
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const result = readBirthDate(text, today);
  const isValid = result instanceof Date;
  const showMessage = Boolean(text.trim()) || submitted;
  const message = !showMessage
    ? ""
    : isValid
      ? formatLifeBirthDatePreview(result)
      : result;
  const isError = showMessage && !isValid;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (isValid) onSubmit(result);
  };

  return (
    <form className="flex w-full flex-col gap-3" noValidate onSubmit={submit}>
      <label className="flex flex-col gap-1.5 text-sm text-text" htmlFor={id}>
        When were you born?
        <input
          aria-describedby={`${id}-preview`}
          aria-invalid={isError || undefined}
          autoComplete="bday"
          className="c-life-input h-11 w-full rounded-lg border border-border px-3 text-base"
          id={id}
          onChange={(event) => setText(event.target.value)}
          placeholder="Sep 14, 1990"
          ref={inputRef}
          type="text"
          value={text}
        />
      </label>
      <p
        aria-live="polite"
        className={`-mt-1 h-4 text-xs ${isError ? "text-danger" : "text-text-muted"}`}
        id={`${id}-preview`}
      >
        {message || " "}
      </p>
      <button
        className="c-button c-button-primary c-button-elevated inline-flex h-10 w-full items-center justify-center rounded-full"
        type="submit"
      >
        Continue
        <ShortcutKeys className="ml-2" keys="Enter" />
      </button>
      <button
        className="self-center rounded-sm text-sm text-text-muted underline-offset-4 hover:text-text hover:underline focus-visible:outline-2 focus-visible:outline-accent"
        onClick={() => onSubmit(getRandomBirthDate(today))}
        type="button"
      >
        Use a random birth date
      </button>
    </form>
  );
}
