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
      <button
        className="c-focus-ring inline-flex items-center gap-1 rounded px-1 text-text-muted hover:text-text"
        type="button"
        disabled={checking}
        aria-keyshortcuts="Home"
        onClick={() => onChooseEdge("start")}
      >
        Start <ShortcutHint>Home</ShortcutHint>
      </button>
      <button
        className="c-focus-ring inline-flex items-center gap-1 rounded px-1 text-text-muted hover:text-text"
        type="button"
        disabled={checking}
        aria-keyshortcuts="End"
        onClick={() => onChooseEdge("end")}
      >
        End <ShortcutHint>End</ShortcutHint>
      </button>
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
