import {
  type MouseEvent,
  type Ref,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import { type CalendarId } from "@core/types/domain-primitives";
import dayjs from "@core/util/date/dayjs";
import { MonthGridCell } from "@web/views/Month/MonthGridCell";
import {
  layoutMonthWeeks,
  MONTH_EVENT_TARGET_SIZE,
  type MonthGridOccurrence,
  visibleMonthDay,
} from "@web/views/Month/month-grid-layout";

export interface MonthGridProps {
  allDayRange?: { start: string; last: string };
  /** The day the date keys move, labeled so it reads like Week's edge focus. */
  rangeEdge?: { date: string; label: string };
  window: { monthKey: string; weeks: readonly (readonly string[])[] };
  occurrences: ReadonlyMap<string, readonly MonthGridOccurrence[]>;
  selectedDate: string;
  today: string;
  calendarLookup?: ReadonlyMap<CalendarId, Calendar>;
  onSelectDate(date: string): void;
  onOpenDate(date: string): void;
  onOpenEvent(date: string, occurrence: MonthGridOccurrence): void;
  onEventContextMenu?(
    event: MouseEvent<HTMLButtonElement>,
    date: string,
    occurrence: MonthGridOccurrence,
  ): void;
  dayJump?: boolean;
  /** The unsaved new or edited event, drawn like Week's draft. */
  draftId?: string | null;
  onSelectedCell?: Ref<HTMLTableCellElement>;
}

const EMPTY_LAYOUT = visibleMonthDay(undefined, 1);
const HEADER_HEIGHT = 32;
const ROW_MIN_HEIGHT = 72;
// Date row (h-7), bottom padding (pb-1.5) and bottom border. Undercounting
// lets rows outgrow the viewport, which shows a scrollbar and shifts layout.
const CELL_FIXED_HEIGHT = 35;

export function MonthGrid({
  allDayRange,
  rangeEdge,
  window,
  occurrences,
  selectedDate,
  today,
  calendarLookup,
  onEventContextMenu,
  dayJump,
  draftId = null,
  onSelectedCell,
  ...handlers
}: MonthGridProps) {
  const container = useRef<HTMLDivElement>(null);
  // The view passes fresh handlers on every render. Hand the cells ones that
  // never change, so memo holds and only days that differ render again.
  const latest = useRef(handlers);
  latest.current = handlers;
  const cellHandlers = useMemo(
    () => ({
      onOpenDate: (date: string) => latest.current.onOpenDate(date),
      onOpenEvent: (date: string, item: MonthGridOccurrence) =>
        latest.current.onOpenEvent(date, item),
      onSelectDate: (date: string) => latest.current.onSelectDate(date),
    }),
    [],
  );
  const [capacity, setCapacity] = useState(1);
  const { monthKey, weeks } = window;
  const layouts = useMemo(
    () =>
      layoutMonthWeeks(weeks, occurrences, draftId).map(
        (week) =>
          new Map(
            [...week].map(([date, day]) => [
              date,
              visibleMonthDay(day, capacity, draftId),
            ]),
          ),
      ),
    [weeks, occurrences, capacity, draftId],
  );
  const weekdays = useMemo(
    () => weeks[0]?.map((day) => dayjs.utc(day)) ?? [],
    [weeks],
  );

  useLayoutEffect(() => {
    const viewport = container.current;
    if (!viewport) return;
    const measure = () => {
      const rowHeight = Math.max(
        ROW_MIN_HEIGHT,
        (viewport.clientHeight - HEADER_HEIGHT) / weeks.length,
      );
      const heightCapacity = Math.max(
        1,
        Math.floor((rowHeight - CELL_FIXED_HEIGHT) / MONTH_EVENT_TARGET_SIZE),
      );
      const columnWidth = viewport.clientWidth / 7;
      const widthCapacity = columnWidth < 84 ? 2 : columnWidth < 112 ? 3 : 5;
      setCapacity(Math.min(heightCapacity, widthCapacity));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [weeks.length]);

  return (
    <div
      className="min-h-0 min-w-0 flex-1 scroll-pt-8 overflow-auto"
      ref={container}
    >
      <table
        aria-description="Arrow keys move between dates. Page Up and Page Down change the month. Enter or Space opens the day agenda."
        aria-label={`${dayjs.utc(`${monthKey}-01`).format("MMMM YYYY")} calendar`}
        className="grid h-full w-full min-w-0 grid-rows-[32px_minmax(0,1fr)]"
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a keyboard calendar is an interactive ARIA grid.
        role="grid"
        style={{
          minHeight: HEADER_HEIGHT + weeks.length * ROW_MIN_HEIGHT,
        }}
      >
        <thead className="sticky top-0 z-5 block bg-background">
          <tr className="grid h-full grid-cols-7 items-end text-center">
            {weekdays.map((day) => (
              <th
                aria-label={day.format("dddd")}
                className="border-border border-b px-1 pb-1 text-sm text-text-muted"
                key={day.day()}
                scope="col"
              >
                {day.format("ddd")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          className="grid min-h-0"
          style={{
            gridTemplateRows: `repeat(${weeks.length}, minmax(${ROW_MIN_HEIGHT}px, 1fr))`,
          }}
        >
          {weeks.map((days, row) => (
            <tr className="grid min-h-0 grid-cols-7" key={days[0]}>
              {days.map((date, column) => (
                <MonthGridCell
                  isInAllDayRange={Boolean(
                    allDayRange &&
                      date >= allDayRange.start &&
                      date <= allDayRange.last,
                  )}
                  calendarLookup={calendarLookup}
                  date={date}
                  dayJump={dayJump}
                  inMonth={date.startsWith(monthKey)}
                  isRowStart={column === 0}
                  isRowEnd={column === days.length - 1}
                  isSelected={date === selectedDate}
                  isToday={date === today}
                  today={today}
                  key={date}
                  isPickingAllDayRange={Boolean(allDayRange)}
                  edgeLabel={
                    rangeEdge?.date === date ? rangeEdge.label : undefined
                  }
                  layout={layouts[row]?.get(date) ?? EMPTY_LAYOUT}
                  onEventContextMenu={onEventContextMenu}
                  {...cellHandlers}
                  draftId={draftId}
                  selectedRef={
                    date === selectedDate ? onSelectedCell : undefined
                  }
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
