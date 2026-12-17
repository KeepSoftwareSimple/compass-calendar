import dayjs from "@core/util/date/dayjs";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import {
  type MonthAllDayRange,
  monthAllDayBounds,
} from "@web/views/Month/month-all-day-range";

export function MonthAllDayRangeControls({
  range,
  editing,
  checking = false,
  onConfirm,
  onCancel,
}: {
  range: MonthAllDayRange;
  editing: boolean;
  checking?: boolean;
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

  const hint = (key: string) => (
    <ShortcutHint className="font-medium" variant="plain">
      {key}
    </ShortcutHint>
  );

  // Sits in the header hint slot, styled like the other Month hints, so
  // starting a range never adds a row or moves the grid.
  return (
    <section
      aria-label={editing ? "Adjust all-day dates" : "New all-day event"}
      aria-busy={checking || undefined}
      className="flex min-w-0 shrink items-center gap-4 overflow-hidden whitespace-nowrap text-text-muted text-xs"
    >
      <p className="truncate text-text" role="status">
        {start === last ? label(start) : `${label(start)} to ${label(last)}`}
        <span className="text-text-muted"> · {edge}</span>
      </p>
      <span className="hidden items-center gap-1 lg:inline-flex">
        {hint("←→")}
        <span className="sr-only">Arrow keys: </span>
        Adjust dates
      </span>
      <span className="hidden items-center gap-1 xl:inline-flex">
        {hint("Home")}
        <span className="sr-only">Home: </span>
        Start
        {hint("End")}
        <span className="sr-only">End: </span>
        End
      </span>
      <button
        className="c-focus-ring inline-flex min-h-6 items-center gap-1 rounded px-1 hover:text-text"
        type="button"
        aria-disabled={checking || undefined}
        aria-keyshortcuts="Enter"
        onClick={() => {
          if (!checking) onConfirm();
        }}
      >
        <span className="hidden lg:inline">{hint("Enter")}</span>
        {checking ? "Checking event…" : "Details"}
      </button>
      <button
        className="c-focus-ring inline-flex min-h-6 items-center gap-1 rounded px-1 hover:text-text"
        type="button"
        aria-keyshortcuts="Escape"
        onClick={onCancel}
      >
        <span className="hidden lg:inline">{hint("Esc")}</span>
        Cancel
      </button>
    </section>
  );
}
