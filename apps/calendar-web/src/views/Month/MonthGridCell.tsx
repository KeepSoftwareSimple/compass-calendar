import cn from "classnames";
import { type MouseEvent, memo, type Ref } from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import { type CalendarId } from "@core/types/domain-primitives";
import dayjs from "@core/util/date/dayjs";
import {
  getEventPalette,
  useEventPalette,
} from "@web/common/styles/theme.util";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { EMPTY_HIDDEN_EVENT_IDS } from "@web/events/hidden/hidden-event-id";
import {
  calendarAccentAccessibleSuffix,
  calendarGradient,
  mergedCalendarStops,
} from "@web/grid/components/calendar-accent.util";
import { resolveGridEventCardChrome } from "@web/grid/grid-event-card-chrome";
import { useNowCuePulse } from "@web/grid/now-cue/useNowCuePulse";
import {
  MONTH_EVENT_TARGET_SIZE,
  type MonthGridOccurrence,
  timelinePosition,
  type visibleMonthDay,
} from "@web/views/Month/month-grid-layout";

type Props = {
  calendarLookup?: ReadonlyMap<CalendarId, Calendar>;
  date: string;
  dayJump?: boolean;
  eventOrder?: readonly MonthGridOccurrence[];
  inMonth: boolean;
  isInAllDayRange?: boolean;
  isPickingAllDayRange?: boolean;
  isRowStart: boolean;
  isRowEnd: boolean;
  isSelected: boolean;
  isToday: boolean;
  layout: ReturnType<typeof visibleMonthDay>;
  nowMinute?: number;
  onEventContextMenu?(
    event: MouseEvent<HTMLButtonElement>,
    date: string,
    occurrence: MonthGridOccurrence,
  ): void;
  onOpenDate(date: string): void;
  onOpenEvent(date: string, occurrence: MonthGridOccurrence): void;
  onSelectDate(date: string): void;
  preview?: MonthGridOccurrence;
  selectedRef?: Ref<HTMLTableCellElement>;
};

const EMPTY_LOOKUP = new Map<CalendarId, Calendar>();

function titleFor({ event, hidden }: MonthGridOccurrence) {
  if (event.isBusy) return "Busy";
  if (hidden) return "Hidden event";
  return event.title || "Untitled event";
}

function timeFor(minute: number) {
  return dayjs.utc(0).add(minute, "minute").format("h:mm A").replace(":00", "");
}

function chromeFor(
  lookup: ReadonlyMap<CalendarId, Calendar>,
  item: MonthGridOccurrence,
) {
  const chrome = resolveGridEventCardChrome(
    lookup,
    item.event,
    EMPTY_HIDDEN_EVENT_IDS,
  );
  const calendar = item.event.isBusy ? null : chrome.calendarIdentity;
  const fill =
    chrome.focusColor ??
    getEventPalette(item.event.color, item.event.colorHex).base;
  const stops = calendar ? mergedCalendarStops(calendar) : null;
  return {
    fill: item.hidden ? "var(--color-text-muted)" : fill,
    fillImage: !item.hidden && stops ? calendarGradient(stops) : undefined,
    labelSuffix:
      !item.hidden && calendar ? calendarAccentAccessibleSuffix(calendar) : "",
  };
}

export const MonthGridCell = memo(function MonthGridCell({
  calendarLookup = EMPTY_LOOKUP,
  date,
  dayJump,
  eventOrder,
  inMonth,
  isInAllDayRange,
  isPickingAllDayRange,
  isRowStart,
  isRowEnd,
  isSelected,
  isToday,
  layout,
  nowMinute,
  onEventContextMenu,
  onOpenDate,
  onOpenEvent,
  onSelectDate,
  preview,
  selectedRef,
}: Props) {
  // Track the shared event palette so fallback accents follow appearance changes.
  useEventPalette();
  const { pulsing, pulseKey } = useNowCuePulse();
  const eventNumber = (item: MonthGridOccurrence) =>
    !dayJump && !isPickingAllDayRange
      ? (eventOrder?.findIndex(({ id }) => id === item.id) ?? -1) + 1
      : 0;
  const numberFor = (item: MonthGridOccurrence) =>
    eventNumber(item) > 0 ? (
      <ShortcutHint className="shrink-0">{eventNumber(item)}</ShortcutHint>
    ) : null;
  const dateLabel = dayjs.utc(date).format("dddd, MMMM D, YYYY");
  const dayNumber = date.endsWith("-01")
    ? dayjs.utc(date).format("MMM D")
    : String(Number(date.slice(-2)));
  const openDay = (event: MouseEvent<HTMLButtonElement>) => {
    if (isPickingAllDayRange) return;
    event.stopPropagation();
    onOpenDate(date);
  };
  const activatable = (item: MonthGridOccurrence) => ({
    "data-month-interaction-event-id": item.id,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      onOpenEvent(date, item);
    },
    onContextMenu: onEventContextMenu
      ? (event: MouseEvent<HTMLButtonElement>) =>
          onEventContextMenu(event, date, item)
      : undefined,
  });
  const laneEnds = [0, 0, 0];
  const nowLeft =
    nowMinute === undefined
      ? undefined
      : timelinePosition(nowMinute, nowMinute).left;

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the Month shortcut controller handles keyboard selection and activation for the composite grid.
    <td
      aria-current={isToday ? "date" : undefined}
      aria-selected={isSelected}
      className={cn(
        "relative min-w-0 cursor-default border-border border-r border-b px-1.5 pb-1.5 align-top focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-solid forced-colors:focus-visible:-outline-offset-2",
        !inMonth && !isInAllDayRange && "bg-surface",
        isInAllDayRange && "border-b-2 border-b-accent bg-accent/15",
        isSelected && "z-1 ring-1 ring-accent ring-inset",
        isSelected && !isInAllDayRange && "bg-accent/5",
      )}
      onClick={(event) => {
        event.currentTarget.focus();
        onSelectDate(date);
      }}
      ref={selectedRef}
      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: this cell belongs to a focusable ARIA grid.
      role="gridcell"
      tabIndex={isSelected ? 0 : -1}
    >
      <span className="sr-only">
        {dateLabel}, {layout.count} {layout.count === 1 ? "event" : "events"}
      </span>
      <div className="flex h-7 items-center justify-between gap-0.5 px-0.5">
        <button
          aria-label={
            isPickingAllDayRange
              ? undefined
              : `${dayNumber}, open agenda for ${dateLabel}`
          }
          className={cn(
            "c-focus-ring h-6 min-w-6 truncate rounded px-0.5 text-sm tabular-nums leading-none",
            !isPickingAllDayRange && "cursor-pointer hover:underline",
            isToday
              ? "font-semibold text-accent underline decoration-2 underline-offset-3"
              : inMonth
                ? "text-text"
                : "text-text-muted",
            isToday && pulsing && "c-now-cue-label-shimmer",
          )}
          key={pulseKey("month-date", isToday)}
          onClick={openDay}
          tabIndex={-1}
          type="button"
        >
          {dayNumber}
        </button>
        {inMonth && dayJump && (
          <ShortcutHint reserveSpaceWhenHidden={false}>
            {date.slice(-2)}
          </ShortcutHint>
        )}
      </div>
      <div
        aria-hidden
        className={cn(
          "relative mb-1 h-2.5 rounded-xs",
          layout.timeline.length > 0 || preview
            ? "bg-border/60"
            : "bg-border/30",
        )}
      >
        <span className="absolute inset-y-0 left-1/2 w-px bg-border-strong" />
        {layout.timeline.map((item) => {
          const available = laneEnds.findIndex(
            (end) => end <= item.startMinute,
          );
          const lane = available < 0 ? laneEnds.length - 1 : available;
          laneEnds[lane] = Math.max(laneEnds[lane] ?? 0, item.endMinute);
          const chrome = chromeFor(calendarLookup, item);
          return (
            <span
              className={cn(
                "absolute h-0.5 min-w-px rounded-xs",
                item.hidden && "opacity-60",
              )}
              key={item.id}
              style={{
                ...timelinePosition(item.startMinute, item.endMinute),
                top: 1 + lane * 3,
                backgroundColor: chrome.fill,
                backgroundImage: chrome.fillImage,
              }}
            />
          );
        })}
        {preview && (
          <span
            className="absolute inset-y-0 z-1 min-w-px rounded-xs border border-accent border-dashed bg-accent/35"
            style={
              preview.event.isAllDay
                ? timelinePosition(0, 1440)
                : timelinePosition(preview.startMinute, preview.endMinute)
            }
          />
        )}
        {nowLeft !== undefined && (
          <span
            className="absolute -inset-y-0.5 z-2 w-0.5 bg-accent"
            style={nowLeft === "100%" ? { right: 0 } : { left: nowLeft }}
          />
        )}
      </div>
      {preview && (
        <span className="sr-only">Event preview: {titleFor(preview)}</span>
      )}
      <div
        className="relative"
        style={{ height: layout.used * MONTH_EVENT_TARGET_SIZE }}
      >
        {layout.allDay.map(({ item, lane }) => {
          const joinsLeft = item.continuesBefore && !isRowStart;
          const joinsRight = item.continuesAfter && !isRowEnd;
          const continuesFromPreviousWeek = item.continuesBefore && isRowStart;
          const continuesIntoNextWeek = item.continuesAfter && isRowEnd;
          const title = titleFor(item);
          const chrome = chromeFor(calendarLookup, item);
          return (
            <button
              aria-label={`All-day: ${eventNumber(item) ? `${eventNumber(item)} ` : ""}${title}${item.continuesBefore ? ", continues from earlier" : ""}${item.continuesAfter ? ", continues after today" : ""}${chrome.labelSuffix}`}
              className={cn(
                "absolute flex h-6 min-w-6 items-center gap-1 overflow-hidden border-border px-1 text-left text-text text-xs hover:brightness-110 focus-visible:z-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1",
                joinsLeft
                  ? "-left-2 rounded-l-none"
                  : "left-0 rounded-l-sm border-l",
                joinsRight
                  ? "-right-2 rounded-r-none"
                  : "right-0 rounded-r-sm border-r",
                item.hidden && "border-dotted",
              )}
              key={item.id}
              style={{
                top: lane * MONTH_EVENT_TARGET_SIZE,
                backgroundColor: `color-mix(in srgb, ${chrome.fill} 35%, var(--color-background))`,
              }}
              tabIndex={-1}
              type="button"
              {...activatable(item)}
            >
              {numberFor(item)}
              {continuesFromPreviousWeek && (
                <span aria-hidden className="shrink-0">
                  ‹
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">
                {!joinsLeft && title}
              </span>
              {continuesIntoNextWeek && (
                <span aria-hidden className="ml-auto shrink-0">
                  ›
                </span>
              )}
            </button>
          );
        })}
      </div>
      {layout.timed.map((item) => {
        const title = titleFor(item);
        const time = item.continuesBefore ? null : timeFor(item.startMinute);
        const chrome = chromeFor(calendarLookup, item);
        return (
          <button
            className="c-focus-ring flex h-6 w-full min-w-6 items-center gap-1 overflow-hidden px-0.5 text-left text-text text-xs hover:bg-surface"
            key={item.id}
            tabIndex={-1}
            type="button"
            {...activatable(item)}
          >
            <span
              aria-hidden
              className="size-1 shrink-0 rounded-full"
              style={{
                backgroundColor: chrome.fill,
                backgroundImage: chrome.fillImage,
              }}
            />
            {time && (
              <span className="shrink-0 text-text-muted tabular-nums">
                {time}{" "}
              </span>
            )}
            {!time && (
              <span className="sr-only">Continues from yesterday:</span>
            )}
            {numberFor(item)}
            <span className="min-w-0 truncate">{title}</span>
            {chrome.labelSuffix && (
              <span className="sr-only">{chrome.labelSuffix}</span>
            )}
          </button>
        );
      })}
      {layout.overflow > 0 && (
        <button
          aria-label={`Show +${layout.overflow} more ${layout.overflow === 1 ? "event" : "events"} for ${dateLabel}`}
          className="c-focus-ring flex h-6 w-full min-w-6 items-center px-0.5 text-left font-medium text-accent text-xs hover:underline"
          data-month-overflow
          onClick={openDay}
          tabIndex={isSelected ? 0 : -1}
          type="button"
        >
          <span className="truncate">+{layout.overflow} more</span>
        </button>
      )}
    </td>
  );
});
