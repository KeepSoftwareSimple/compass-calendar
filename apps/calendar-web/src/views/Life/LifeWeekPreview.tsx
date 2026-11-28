import { CalendarBlankIcon } from "@phosphor-icons/react/dist/csr/CalendarBlank";
import { formatDateInputValue, getLifeDotLabel } from "@core/life/life-math";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import { LifeWeekEvents } from "@web/views/Life/LifeWeekEvents";

const weekDates = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

interface Props {
  week: number | null;
  start: Date | null;
  historical: boolean;
  onOpenWeek?: () => void;
}

export function LifeWeekPreview({
  week,
  start,
  historical,
  onOpenWeek,
}: Props) {
  const end = start && new Date(start);
  end?.setDate(end.getDate() + 6);
  const date = start ? formatDateInputValue(start) : null;
  return (
    <section
      aria-label="Week preview"
      className="flex min-h-32 flex-1 flex-col gap-2 border-border border-t pt-3 text-xs"
    >
      <div className="flex min-h-7 shrink-0 items-center justify-between gap-2">
        <h2 className="font-medium text-text">Selected week</h2>
        {onOpenWeek && (
          <TooltipWrapper description="Open week in calendar" shortcut="Enter">
            <button
              type="button"
              aria-label="Open week in calendar"
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-text/10 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
              onClick={onOpenWeek}
            >
              <CalendarBlankIcon aria-hidden="true" size={16} />
            </button>
          </TooltipWrapper>
        )}
      </div>
      <p aria-live="polite" className="shrink-0 text-text-muted">
        {start && end && week !== null ? (
          <>
            {getLifeDotLabel(week + 1)}
            <span className="block text-text">
              {weekDates.formatRange(start, end)}
            </span>
          </>
        ) : (
          "Select a week to see its events."
        )}
      </p>
      {date && (
        <section
          key={date}
          aria-label="Week events"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to be able to scroll the event list.
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-2 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:outline-accent"
        >
          <LifeWeekEvents date={date} historical={historical} />
        </section>
      )}
    </section>
  );
}
