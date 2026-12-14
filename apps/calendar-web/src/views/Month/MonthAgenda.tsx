import { type Ref } from "react";
import dayjs from "@core/util/date/dayjs";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { type MonthOccurrence } from "@web/views/Month/month-occurrences";

export function MonthAgenda({
  date,
  occurrences,
  focusedId,
  showLabels,
  canCreate = false,
  canNudge = false,
  canAdjustDates = false,
  onClose,
  onFocus,
  onOpen,
  agendaRef,
}: {
  date: string;
  occurrences: readonly MonthOccurrence[];
  focusedId: string | null;
  showLabels: boolean;
  canCreate?: boolean;
  canNudge?: boolean;
  canAdjustDates?: boolean;
  onClose?: () => void;
  onFocus: (id: string) => void;
  onOpen: (item: MonthOccurrence) => void;
  agendaRef: Ref<HTMLElement>;
}) {
  return (
    <section
      aria-label="Day agenda"
      className="flex h-63 shrink-0 flex-col gap-2"
      ref={agendaRef}
      tabIndex={-1}
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="min-w-0 font-medium text-sm text-text">
          {dayjs.utc(date).format("dddd, MMMM D")}
        </h2>
        {onClose && (
          <button
            aria-label="Close day agenda"
            className="c-focus-ring min-h-6 shrink-0 rounded border border-border px-1.5 text-text-muted text-xs hover:text-text"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        )}
      </div>
      {occurrences.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-text-muted text-xs">
          {showLabels ? (
            <span>Type an event number to focus it.</span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <ShortcutHint>F</ShortcutHint>
              <span className="sr-only">F: </span>
              Show event numbers
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <ShortcutHint>Enter</ShortcutHint>
            <span className="sr-only">Enter: </span>
            Open details
          </span>
          {focusedId && canAdjustDates && !showLabels && (
            <span className="inline-flex items-center gap-1.5">
              <ShortcutHint>⇧ Enter</ShortcutHint>
              <span className="sr-only">Shift+Enter: </span>
              Adjust dates
            </span>
          )}
          {focusedId && canNudge && !showLabels && (
            <span className="inline-flex items-center gap-1.5">
              <ShortcutHint>⇧ ←/→</ShortcutHint>
              <span className="sr-only">Shift+Left or Right: </span>
              Move by a day
            </span>
          )}
        </div>
      )}
      {occurrences.length === 0 ? (
        <p className="text-sm text-text-muted">
          {canCreate ? "No events. Type a time to add one." : "No events."}
        </p>
      ) : (
        <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {occurrences.map((item, index) => (
            <li key={item.id}>
              <button
                className="c-focus-ring flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-text hover:bg-text/10"
                type="button"
                aria-current={focusedId === item.id || undefined}
                data-month-interaction-event-id={item.id}
                tabIndex={
                  focusedId === item.id || (!focusedId && index === 0) ? 0 : -1
                }
                onFocus={() => onFocus(item.id)}
                onClick={() => onOpen(item)}
              >
                <span className="w-14 shrink-0 text-text-muted text-xs tabular-nums">
                  {item.event.isAllDay ? (
                    "All day"
                  ) : item.continuesBefore ? (
                    <>
                      <span aria-hidden>Continues</span>
                      <span className="sr-only">
                        Continues from yesterday:{" "}
                      </span>
                    </>
                  ) : (
                    dayjs
                      .utc()
                      .startOf("day")
                      .add(item.startMinute, "minute")
                      .format("h:mma")
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {item.event.isBusy
                    ? "Busy"
                    : item.hidden
                      ? "Hidden event"
                      : item.event.title || "Untitled event"}
                </span>
                {showLabels && (
                  <>
                    <ShortcutHint className="shrink-0">
                      {index + 1}
                    </ShortcutHint>
                    <span className="sr-only">Event number {index + 1}</span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
