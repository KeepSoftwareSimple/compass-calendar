import { type Ref } from "react";
import dayjs from "@core/util/date/dayjs";
import { type MonthOccurrence } from "@web/views/Month/month-occurrences";

export function MonthAgenda({
  date,
  occurrences,
  focusedId,
  showLabels,
  onFocus,
  onOpen,
  agendaRef,
}: {
  date: string;
  occurrences: readonly MonthOccurrence[];
  focusedId: string | null;
  showLabels: boolean;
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
      <h2 className="shrink-0 font-medium text-sm text-text">
        {dayjs.utc(date).format("dddd, MMMM D")}
      </h2>
      {occurrences.length === 0 ? (
        <p className="text-sm text-text-muted">
          No events. Type a time to add one.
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
                  <kbd className="shrink-0 text-text-muted text-xs">
                    {index + 1}
                  </kbd>
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
