import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { type Ref } from "react";
import dayjs from "@core/util/date/dayjs";
import { ArrowButton } from "@web/components/Button/ArrowButton";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { pulseClickTaughtShortcut } from "@web/shortcuts/pointer-intent/pulseClickTaughtShortcut";
import { isRealMouseClick } from "@web/shortcuts/pointer-intent/real-mouse-click";
import { type MonthOccurrence } from "@web/views/Month/month-occurrences";

export function MonthAgenda({
  date,
  occurrences,
  focusedId,
  showLabels,
  moveNotice,
  canCreate = false,
  canNudge = false,
  onAdjustDates,
  onClose,
  onNextDay,
  onPreviousDay,
  onCreateTimed,
  onCreateAllDay,
  onFocus,
  onOpen,
  agendaRef,
}: {
  date: string;
  occurrences: readonly MonthOccurrence[];
  focusedId: string | null;
  showLabels: boolean;
  moveNotice?: string;
  canCreate?: boolean;
  canNudge?: boolean;
  onAdjustDates?: () => boolean;
  onClose?: () => void;
  onNextDay?: () => void;
  onPreviousDay?: () => void;
  onCreateTimed?: () => void;
  onCreateAllDay?: () => void;
  onFocus: (id: string) => void;
  onOpen: (item: MonthOccurrence) => void;
  agendaRef: Ref<HTMLElement>;
}) {
  return (
    <section
      aria-label="Day agenda"
      className="relative flex min-h-0 flex-1 flex-col gap-2 px-0.5 focus:outline-none"
      ref={agendaRef}
      tabIndex={-1}
    >
      <div className="flex shrink-0 items-center gap-1 pr-7">
        {onPreviousDay && (
          <ArrowButton
            direction="left"
            label="Previous day"
            onClick={onPreviousDay}
            tabIndex={-1}
          />
        )}
        <h2 className="min-w-0 flex-1 font-medium text-sm text-text">
          {dayjs.utc(date).format("dddd, MMMM D")}
        </h2>
        {onNextDay && (
          <ArrowButton
            direction="right"
            label="Next day"
            onClick={onNextDay}
            tabIndex={-1}
          />
        )}
      </div>
      {moveNotice && (
        <p className="shrink-0 text-text-muted text-xs" role="status">
          {moveNotice}
        </p>
      )}
      {canCreate && (
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            className="c-focus-ring inline-flex min-h-8 items-center gap-1.5 rounded border border-border px-2 text-sm text-text hover:bg-text/10"
            data-month-agenda-primary-action=""
            onClick={(click) => {
              onCreateTimed?.();
              if (isRealMouseClick(click))
                pulseClickTaughtShortcut("create-timed");
            }}
            type="button"
          >
            New event <ShortcutHint>C</ShortcutHint>
          </button>
          <button
            className="c-focus-ring inline-flex min-h-8 items-center gap-1.5 rounded border border-border px-2 text-sm text-text hover:bg-text/10"
            onClick={(click) => {
              onCreateAllDay?.();
              if (isRealMouseClick(click))
                pulseClickTaughtShortcut("create-allday");
            }}
            type="button"
          >
            New all-day event <ShortcutHint>⇧ C</ShortcutHint>
          </button>
        </div>
      )}
      {occurrences.length === 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-text-muted">No events.</p>
        </div>
      ) : (
        <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1">
          {occurrences.map((item, index) => (
            <li key={item.id}>
              <button
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-text transition-colors hover:bg-text/10 focus-visible:bg-text/15 focus-visible:outline-none aria-current:bg-text/15 forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-accent forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-offset-1"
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
                    : item.event.title || "Untitled event"}
                </span>
                {
                  <>
                    <ShortcutHint className="shrink-0">
                      {index + 1}
                    </ShortcutHint>
                    <span className="sr-only">Event number {index + 1}</span>
                  </>
                }
              </button>
            </li>
          ))}
        </ol>
      )}
      {focusedId && occurrences.length > 0 && (
        <p className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-1 text-text-muted text-xs">
          <span className="inline-flex items-center gap-1">
            <ShortcutHint className="font-medium" variant="plain">
              Enter
            </ShortcutHint>
            <span className="sr-only">Enter: </span>
            Open details
          </span>
          {onAdjustDates && !showLabels && (
            <button
              className="c-focus-ring inline-flex items-center gap-1 rounded px-1 hover:text-text"
              type="button"
              aria-keyshortcuts="Shift+Enter"
              onClick={() => onAdjustDates()}
            >
              Adjust dates
              <ShortcutHint className="font-medium" variant="plain">
                ⇧Enter
              </ShortcutHint>
            </button>
          )}
          {canNudge && !showLabels && (
            <span className="inline-flex items-center gap-1">
              <ShortcutHint className="font-medium" variant="plain">
                ⇧←/→
              </ShortcutHint>
              <span className="sr-only">Shift+Left or Right: </span>
              Move event by a day
            </span>
          )}
        </p>
      )}
      {onClose && (
        <button
          aria-label="Close day agenda"
          className="c-focus-ring absolute top-0 right-0.5 flex size-6 items-center justify-center rounded text-text-muted hover:text-text"
          onClick={onClose}
          title="Close (Esc)"
          type="button"
        >
          <XIcon aria-hidden="true" size={16} />
        </button>
      )}
    </section>
  );
}
