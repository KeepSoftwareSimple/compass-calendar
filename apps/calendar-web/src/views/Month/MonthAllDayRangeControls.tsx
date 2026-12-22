import cn from "classnames";
import dayjs from "@core/util/date/dayjs";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import {
  type MonthAllDayRange,
  monthAllDayBounds,
  monthRangeEdge,
} from "@web/views/Month/month-all-day-range";

const BUTTON =
  "c-focus-ring inline-flex min-h-6 shrink-0 items-center gap-1 rounded px-1 hover:text-text";

export function MonthAllDayRangeControls({
  range,
  editing,
  checking = false,
  onChooseEdge,
  onConfirm,
  onCancel,
}: {
  range: MonthAllDayRange;
  editing: boolean;
  checking?: boolean;
  onChooseEdge(edge: "start" | "end"): void;
  onConfirm(): void;
  onCancel(): void;
}) {
  const { start, last } = monthAllDayBounds(range);
  const label = (date: string) => dayjs.utc(date).format("MMM D, YYYY");
  const edge = monthRangeEdge(range);

  const edgeButton = (which: "start" | "end", text: string) => (
    <button
      aria-pressed={edge === which}
      className={cn(BUTTON, edge === which && "font-medium text-text")}
      disabled={checking}
      onClick={() => onChooseEdge(which)}
      type="button"
    >
      {text}
    </button>
  );

  // Sits in the header hint slot, styled like the other Month hints, so
  // starting a range never adds a row or moves the grid.
  return (
    <section
      aria-label={editing ? "Adjust all-day dates" : "New all-day event"}
      aria-busy={checking || undefined}
      className="flex min-w-0 shrink items-center gap-1 overflow-hidden whitespace-nowrap text-text-muted text-xs sm:gap-2 xl:gap-4"
    >
      <p className="truncate text-text" role="status">
        {start === last ? label(start) : `${label(start)} to ${label(last)}`}
        {edge && <span className="text-text-muted"> · moving {edge}</span>}
      </p>
      <span className="hidden items-center gap-1 lg:inline-flex">
        <ShortcutKeys keys={["ArrowLeft", "ArrowRight"]} />
        <span className="sr-only">Arrow keys: </span>
        Move
      </span>
      <span className="inline-flex items-center">
        <span className="hidden lg:inline-flex">
          <ShortcutKeys keys="Tab" />
          <span className="sr-only">Tab switches between </span>
        </span>
        {edgeButton("start", "Start")}
        {edgeButton("end", "End")}
      </span>
      <button
        className={BUTTON}
        type="button"
        aria-disabled={checking || undefined}
        aria-keyshortcuts="Enter"
        onClick={() => {
          if (!checking) onConfirm();
        }}
      >
        <span className="hidden lg:inline-flex">
          <ShortcutKeys keys="Enter" />
        </span>
        {checking ? "Checking event…" : editing ? "Save" : "Details"}
      </button>
      <button
        className={BUTTON}
        type="button"
        aria-keyshortcuts="Escape"
        onClick={onCancel}
      >
        <span className="hidden lg:inline-flex">
          <ShortcutKeys keys="Esc" />
        </span>
        Cancel
      </button>
    </section>
  );
}
