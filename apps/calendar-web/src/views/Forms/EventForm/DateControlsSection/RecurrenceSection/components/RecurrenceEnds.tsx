import { useId } from "react";
import { EndsOnDate } from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/components/EndsOnDate";

export interface RecurrenceEndsProps {
  until: Date | null;
  /** An occurrence count from a rule made elsewhere (Google's "After"). */
  count: number | null;
  minDate: string;
  /** End date picked when switching to "On" with none set yet. */
  defaultUntil: Date;
  setUntil: (date: Date | null) => void;
  setEndsNever: () => void;
}

const radioClassName =
  "size-3.5 cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2";

/**
 * Never, or On a date. Native radios, so arrow keys move between them and
 * Tab goes on to the date field. A count-based end (Google's "After N
 * occurrences") shows as a third choice only when the rule already has one.
 */
export const RecurrenceEnds = ({
  until,
  count,
  minDate,
  defaultUntil,
  setUntil,
  setEndsNever,
}: RecurrenceEndsProps) => {
  const name = useId();
  const mode = until ? "on" : count ? "after" : "never";

  return (
    <div
      aria-label="Ends"
      className="mb-1 flex min-h-9.5 w-full basis-full flex-wrap items-center gap-x-3 gap-y-1 p-0"
      role="radiogroup"
    >
      <span className="relative text-m">Ends:</span>

      <label className="flex cursor-pointer items-center gap-1.5 text-m">
        <input
          checked={mode === "never"}
          className={radioClassName}
          name={name}
          onChange={setEndsNever}
          type="radio"
        />
        Never
      </label>

      <label className="flex cursor-pointer items-center gap-1.5 text-m">
        <input
          checked={mode === "on"}
          className={radioClassName}
          name={name}
          onChange={() => setUntil(defaultUntil)}
          type="radio"
        />
        On
      </label>

      {mode === "on" && (
        <EndsOnDate until={until} minDate={minDate} setUntil={setUntil} />
      )}

      {mode === "after" && (
        <label className="flex cursor-pointer items-center gap-1.5 text-m">
          <input
            checked
            className={radioClassName}
            name={name}
            readOnly
            type="radio"
          />
          After {count} times
        </label>
      )}
    </div>
  );
};
