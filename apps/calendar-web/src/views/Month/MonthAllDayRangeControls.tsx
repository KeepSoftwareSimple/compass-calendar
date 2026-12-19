import dayjs from "@core/util/date/dayjs";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import {
  type MonthAllDayRange,
  monthAllDayBounds,
} from "@web/views/Month/month-all-day-range";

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
  const edge =
    range.moving === range.fixed
      ? "one day"
      : range.moving === start
        ? "adjusting start"
        : "adjusting end";

  const hint = (keys: string | string[]) => <ShortcutKeys keys={keys} />;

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
        <span className="text-text-muted"> · {edge}</span>
      </p>
      <span className="hidden items-center gap-1 lg:inline-flex">
        {hint(["ArrowLeft", "ArrowRight"])}
        <span className="sr-only">Arrow keys: </span>
        Adjust dates
      </span>
      <button
        className="c-focus-ring inline-flex min-h-6 shrink-0 items-center gap-1 rounded px-1 text-text-muted hover:text-text"
        type="button"
        disabled={checking}
        aria-keyshortcuts="Home"
        onClick={() => onChooseEdge("start")}
      >
        <span className="hidden xl:inline-flex">{hint("Home")}</span>
        Start
      </button>
      <button
        className="c-focus-ring inline-flex min-h-6 shrink-0 items-center gap-1 rounded px-1 text-text-muted hover:text-text"
        type="button"
        disabled={checking}
        aria-keyshortcuts="End"
        onClick={() => onChooseEdge("end")}
      >
        <span className="hidden xl:inline-flex">{hint("End")}</span>
        End
      </button>
      <button
        className="c-focus-ring inline-flex min-h-6 items-center gap-1 rounded px-1 hover:text-text"
        type="button"
        aria-disabled={checking || undefined}
        aria-keyshortcuts="Enter"
        onClick={() => {
          if (!checking) onConfirm();
        }}
      >
        <span className="hidden lg:inline-flex">{hint("Enter")}</span>
        {checking ? "Checking event…" : "Details"}
      </button>
      <button
        className="c-focus-ring inline-flex min-h-6 items-center gap-1 rounded px-1 hover:text-text"
        type="button"
        aria-keyshortcuts="Escape"
        onClick={onCancel}
      >
        <span className="hidden lg:inline-flex">{hint("Esc")}</span>
        Cancel
      </button>
    </section>
  );
}
