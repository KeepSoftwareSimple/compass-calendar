import cn from "classnames";
import { type MouseEvent, memo, type Ref } from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import { type CalendarId } from "@core/types/domain-primitives";
import dayjs from "@core/util/date/dayjs";
import {
  isGridEventInteractionReadOnly,
  isGridEventScheduleLocked,
  resolveCalendarCardIdentity,
} from "@web/calendars/useCalendarLookup";
import { theme } from "@web/common/styles/theme";
import { useEventPalette } from "@web/common/styles/theme.util";
import { EventTitleText } from "@web/events/EventTitleText";
import { calendarAccentAccessibleSuffix } from "@web/grid/components/calendar-accent.util";
import { EventPointerGrips } from "@web/grid/components/EventPointerGrips";
import { GRID_EVENT_READ_ONLY_ATTRIBUTE } from "@web/grid/interaction/view-event-registry";
import { useNowCuePulse } from "@web/grid/now-cue/useNowCuePulse";
import { pulseClickTaughtShortcut } from "@web/shortcuts/pointer-intent/pulseClickTaughtShortcut";
import { isRealMouseClick } from "@web/shortcuts/pointer-intent/real-mouse-click";
import { MONTH_GRID_DATE_ATTRIBUTE } from "@web/views/Month/month-event-drag.util";
import { monthEventCardFill } from "@web/views/Month/month-grid-chrome";
import {
  MONTH_EVENT_TARGET_SIZE,
  type MonthGridOccurrence,
  type visibleMonthDay,
} from "@web/views/Month/month-grid-layout";
import { monthLinkedHoverHandlers } from "@web/views/Month/month-linked-hover";

type Props = {
  calendarLookup?: ReadonlyMap<CalendarId, Calendar>;
  date: string;
  dayJump?: boolean;
  inMonth: boolean;
  isInAllDayRange?: boolean;
  isPickingAllDayRange?: boolean;
  edgeLabel?: string;
  isRowStart: boolean;
  isRowEnd: boolean;
  isSelected: boolean;
  isToday: boolean;
  today: string;
  layout: ReturnType<typeof visibleMonthDay>;
  onEventContextMenu?(
    event: MouseEvent<HTMLButtonElement>,
    date: string,
    occurrence: MonthGridOccurrence,
  ): void;
  onOpenDate(date: string): void;
  onOpenEvent(date: string, occurrence: MonthGridOccurrence): void;
  onSelectDate(date: string): void;
  /** The unsaved new or edited event, drawn like Week's draft. */
  draftId?: string | null;
  selectedRef?: Ref<HTMLTableCellElement>;
};

const EMPTY_LOOKUP = new Map<CalendarId, Calendar>();

// Week marks the event open in the form with a text-colored ring and a
// background-colored gap, so it shows on dark and light fills alike. Month
// draws the same two lines inside each day's piece and leaves the sides open
// where a multi-day piece joins the next day, so the pieces read as one bar.
const DRAFT_SUFFIX = ", draft, not saved yet";
function monthDraftOutline(joinsLeft: boolean, joinsRight: boolean) {
  const line = (width: number, color: string) => [
    `inset 0 ${width}px 0 ${color}`,
    `inset 0 -${width}px 0 ${color}`,
    !joinsLeft && `inset ${width}px 0 0 ${color}`,
    !joinsRight && `inset -${width}px 0 0 ${color}`,
  ];
  return [...line(2, "var(--text)"), ...line(3, "var(--background)")]
    .filter(Boolean)
    .join(", ");
}

function titleFor({ event }: MonthGridOccurrence) {
  if (event.isBusy) return "Busy";
  return event.title;
}

function timeFor(minute: number) {
  return dayjs.utc(0).add(minute, "minute").format("h:mm A").replace(":00", "");
}

function chromeFor(
  lookup: ReadonlyMap<CalendarId, Calendar>,
  item: MonthGridOccurrence,
  isInPast = false,
) {
  const fill = monthEventCardFill(lookup, item.event, isInPast);
  const calendar = item.event.isBusy
    ? null
    : resolveCalendarCardIdentity(lookup, item.event);
  return {
    fill: fill.bgColor,
    fillImage: fill.imageVars?.["--event-bg-image"],
    fillStops: fill.fillStops,
    labelSuffix: calendar ? calendarAccentAccessibleSuffix(calendar) : "",
  };
}

export const MonthGridCell = memo(function MonthGridCell({
  calendarLookup = EMPTY_LOOKUP,
  date,
  dayJump,
  inMonth,
  isInAllDayRange,
  isPickingAllDayRange,
  edgeLabel,
  isRowStart,
  isRowEnd,
  isSelected,
  isToday,
  today,
  layout,
  onEventContextMenu,
  onOpenDate,
  onOpenEvent,
  onSelectDate,
  draftId = null,
  selectedRef,
}: Props) {
  // Track the shared event palette so fallback accents follow appearance changes.
  useEventPalette();
  const { pulsing, pulseKey } = useNowCuePulse();
  const isPast = inMonth && !isToday && date < today;
  // f restyles the day's own label as the key to type, never a second label.
  const showJumpKey = Boolean(dayJump && inMonth);
  const dateLabel = dayjs.utc(date).format("dddd, MMMM D, YYYY");
  const dayNumber = date.endsWith("-01")
    ? dayjs.utc(date).format("MMM D")
    : String(Number(date.slice(-2)));
  const openDay = (event: MouseEvent<HTMLButtonElement>) => {
    if (isPickingAllDayRange) return;
    event.stopPropagation();
    onOpenDate(date);
    if (isRealMouseClick(event)) {
      pulseClickTaughtShortcut("edit-open", {
        message: "On a focused date, press {0} to open its agenda.",
        keys: [["Enter"]],
      });
    }
  };
  const activatable = (item: MonthGridOccurrence) => {
    const readOnly = isGridEventInteractionReadOnly(calendarLookup, item.event);
    return {
      "data-month-interaction-event-id": item.id,
      ...(readOnly ? { [GRID_EVENT_READ_ONLY_ATTRIBUTE]: "true" } : {}),
      ...monthLinkedHoverHandlers,
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        if (isPickingAllDayRange) return;
        event.stopPropagation();
        onOpenEvent(date, item);
        if (isRealMouseClick(event)) {
          pulseClickTaughtShortcut("edit-open", {
            message: "On a focused event, press {0} to open it.",
            keys: [["Enter"]],
          });
        }
      },
      onContextMenu:
        !isPickingAllDayRange && onEventContextMenu
          ? (event: MouseEvent<HTMLButtonElement>) =>
              onEventContextMenu(event, date, item)
          : undefined,
    };
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the Month shortcut controller handles keyboard selection and activation for the composite grid.
    <td
      {...{ [MONTH_GRID_DATE_ATTRIBUTE]: date }}
      aria-current={isToday ? "date" : undefined}
      aria-selected={isSelected}
      className={cn(
        "relative min-w-0 cursor-default border-border border-r border-b px-1.5 pb-1.5 align-top focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-solid forced-colors:focus-visible:-outline-offset-2",
        isRowStart && "border-l",
        !inMonth && !isInAllDayRange && "bg-surface",
        isInAllDayRange && "border-b-2 border-b-accent bg-accent/15",
        isSelected && "z-1 ring-1 ring-accent ring-inset",
        isSelected && !isInAllDayRange && "bg-accent/5",
        // Set by a live drag (useMonthEventDrag) on the days a drop covers.
        "data-month-drop-day:bg-accent/15 forced-colors:data-month-drop-day:outline-2",
      )}
      onClick={(event) => {
        event.currentTarget.focus();
        onSelectDate(date);
        // Blank space opens the day, busy or not: its agenda lists the
        // events and offers New event, so a click never does nothing.
        if (isPickingAllDayRange) return;
        const target = event.target as HTMLElement;
        if (target.closest("button")) return;
        onOpenDate(date);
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
            "c-focus-ring h-6 min-w-6 truncate rounded text-sm tabular-nums leading-none",
            !isPickingAllDayRange && "cursor-pointer hover:underline",
            showJumpKey ? "c-keycap" : "px-0.5",
            !showJumpKey &&
              (isToday
                ? "font-semibold text-accent underline decoration-2 underline-offset-3"
                : isPast
                  ? "text-text-muted"
                  : inMonth
                    ? "text-text"
                    : "text-text-muted"),
            isToday && pulsing && "c-now-cue-label-shimmer",
          )}
          key={pulseKey("month-date", isToday)}
          onClick={openDay}
          tabIndex={-1}
          type="button"
        >
          {showJumpKey ? Number(date.slice(-2)) : dayNumber}
        </button>
        {edgeLabel && (
          <span
            className="truncate font-medium text-accent text-xs"
            aria-hidden
          >
            {edgeLabel}
          </span>
        )}
      </div>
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
          const isDraft = item.id === draftId;
          const movable = !isGridEventScheduleLocked(
            calendarLookup,
            item.event,
          );
          // The week's all-day rule: dim only once the whole event has ended,
          // so a bar spanning today keeps full color on its past days too.
          // Like Week, a draft keeps full color.
          const isInPast =
            !isDraft && dayjs().isAfter(dayjs(item.event.endDate));
          const chrome = chromeFor(calendarLookup, item, isInPast);
          // Bars are 2px shorter than their lane, so stacked bars keep a
          // small gap instead of blending into one block.
          return (
            <button
              className={cn(
                "absolute flex h-5.5 min-w-6 items-center gap-1 overflow-hidden border-border px-1 text-left text-xs hover:brightness-110 focus-visible:z-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1 data-month-linked-hover:brightness-110",
                "data-month-drag-source:opacity-40",
                movable && "cursor-grab",
                joinsLeft
                  ? "-left-2 rounded-l-none"
                  : "left-0 rounded-l-sm border-l",
                joinsRight
                  ? "-right-2 rounded-r-none"
                  : "right-0 rounded-r-sm border-r",
              )}
              key={item.id}
              style={{
                top: lane * MONTH_EVENT_TARGET_SIZE,
                backgroundColor: chrome.fillImage ? undefined : chrome.fill,
                backgroundImage: chrome.fillImage,
                color: theme.getContrastText(chrome.fillStops),
                ...(isDraft && {
                  boxShadow: monthDraftOutline(joinsLeft, joinsRight),
                }),
              }}
              tabIndex={-1}
              type="button"
              {...activatable(item)}
            >
              <span className="sr-only">All-day: </span>
              {item.event.isAllDay && movable && (
                <EventPointerGrips
                  kind="all-day"
                  start={!item.continuesBefore}
                  end={!item.continuesAfter}
                />
              )}
              {continuesFromPreviousWeek && (
                <span aria-hidden className="shrink-0">
                  ‹
                </span>
              )}
              <span
                className={joinsLeft ? "sr-only" : "min-w-0 flex-1 truncate"}
              >
                <EventTitleText title={title} />
              </span>
              <span className="sr-only">
                {item.continuesBefore && ", continues from earlier"}
                {item.continuesAfter && ", continues after today"}
                {chrome.labelSuffix}
                {isDraft && DRAFT_SUFFIX}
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
        const isDraft = item.id === draftId;
        const movable = !isGridEventScheduleLocked(calendarLookup, item.event);
        return (
          <button
            className={cn(
              "c-focus-ring flex h-6 w-full min-w-6 items-center gap-1 overflow-hidden px-0.5 text-left text-text text-xs hover:bg-surface data-month-linked-hover:bg-surface",
              "data-month-drag-source:opacity-40",
              movable && "cursor-grab",
              isDraft && "rounded-sm",
            )}
            key={item.id}
            style={
              isDraft
                ? {
                    boxShadow: monthDraftOutline(false, false),
                  }
                : undefined
            }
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
              <span className="hidden shrink-0 text-text-muted tabular-nums sm:inline">
                {time}{" "}
              </span>
            )}
            {!time && (
              <span className="sr-only">Continues from yesterday:</span>
            )}
            <span className="min-w-0 truncate">
              <EventTitleText title={title} />
            </span>
            {(chrome.labelSuffix || isDraft) && (
              <span className="sr-only">
                {chrome.labelSuffix}
                {isDraft && DRAFT_SUFFIX}
              </span>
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
