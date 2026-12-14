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

  return (
    <section
      aria-label={editing ? "Adjust all-day dates" : "New all-day event"}
      aria-busy={checking || undefined}
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-border border-b px-2 py-2 text-sm"
    >
      <p className="font-medium text-text" role="status">
        {start === last ? label(start) : `${label(start)} to ${label(last)}`}
        <span className="font-normal text-text-muted"> · {edge}</span>
      </p>
      <span className="inline-flex items-center gap-1 text-text-muted">
        <ShortcutHint>← ↑ ↓ →</ShortcutHint>
        <span className="sr-only">Arrow keys: </span>
        Adjust dates
      </span>
      <span className="inline-flex items-center gap-1 text-text-muted">
        <ShortcutHint>Home</ShortcutHint>
        <span className="sr-only">Home: </span>
        Start
        <ShortcutHint>End</ShortcutHint>
        <span className="sr-only">End: </span>
        End
      </span>
      <button
        className="c-focus-ring rounded border border-border px-2 py-1 text-text"
        type="button"
        aria-disabled={checking || undefined}
        aria-keyshortcuts="Enter"
        onClick={() => {
          if (!checking) onConfirm();
        }}
      >
        {checking ? "Checking event…" : "Details"}{" "}
        <ShortcutHint>Enter</ShortcutHint>
      </button>
      <button
        className="c-focus-ring rounded px-2 py-1 text-text-muted"
        type="button"
        aria-keyshortcuts="Escape"
        onClick={onCancel}
      >
        Cancel <ShortcutHint>Esc</ShortcutHint>
      </button>
    </section>
  );
}
