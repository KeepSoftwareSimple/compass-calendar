import { LinkSimpleIcon } from "@phosphor-icons/react/dist/csr/LinkSimple";
import { MapPinIcon } from "@phosphor-icons/react/dist/csr/MapPin";
import {
  type CSSProperties,
  type ForwardedRef,
  forwardRef,
  type MouseEvent,
  useMemo,
} from "react";
import dayjs from "@core/util/date/dayjs";
import { isRecurringEvent } from "@core/util/event/event.util";
import { type CalendarCardIdentity } from "@web/calendars/useCalendarLookup";
import { ZIndex } from "@web/common/constants/web.constants";
import { brighten } from "@web/common/styles/color.utils";
import { theme } from "@web/common/styles/theme";
import { useEventPalette } from "@web/common/styles/theme.util";
import { type GridEvent } from "@web/common/types/web.event.types";
import { getGridCardTimesLabel } from "@web/common/utils/datetime/web.date.util";
import { getLineClamp } from "@web/common/utils/grid/grid.util";
import { type GridGuestResponseState } from "@web/events/attendee-rsvp";
import { EventTitleText } from "@web/events/EventTitleText";
import { getEventLinks } from "@web/events/event-links.util";
import { CalendarAccentStripe } from "@web/grid/components/CalendarAccentStripe";
import {
  eventCardFill,
  GRID_EVENT_SIDEBAR_EDITING_BOX_SHADOW,
  joinGridEventBoxShadow,
} from "@web/grid/components/calendar-accent.util";
import { EventPointerGrips } from "@web/grid/components/EventPointerGrips";
import {
  gridEventCardActivationClick,
  gridEventCardActivationKeyDown,
} from "@web/grid/components/event-card-activation";
import {
  gridEventCardClassName,
  gridEventCardLabelSuffix,
  gridEventCardStyle,
  pastEventFill,
} from "@web/grid/components/grid-event-card-shell";
import { useGridEventEdgeFocus } from "@web/grid/components/useGridEventEdgeFocus";
import {
  COMPACT_EVENT_MAX_HEIGHT,
  GRID_EVENT_TIME_LABEL_FONT_SIZE,
  GRID_EVENT_TIME_LABEL_LINE_HEIGHT,
  GRID_EVENT_TIME_LABEL_OPACITY,
  GRID_EVENT_TITLE_COMPACT_FONT_SIZE,
  GRID_EVENT_TITLE_COMPACT_LINE_HEIGHT,
  GRID_EVENT_TITLE_FONT_SIZE,
  GRID_EVENT_TITLE_LINE_HEIGHT,
  MIN_EVENT_HEIGHT_FOR_TIME_LABEL,
  MIN_EVENT_WIDTH_FOR_TIME_LABEL,
} from "@web/grid/grid.constants";
import { guestResponseAccessiblePrefix } from "@web/grid/grid-event-card-chrome";
import {
  EVENT_CONTENT_ATTRIBUTE,
  EVENT_TIME_LABEL_ATTRIBUTE,
} from "@web/grid/interaction/dom";
import { GRID_EVENT_READ_ONLY_ATTRIBUTE } from "@web/grid/interaction/view-event-registry";
import { type EventPosition } from "@web/grid/types/grid.types";
import { EventRepeatIcon } from "./EventRepeatIcon";

// Bottom-right icon slots, right to left: repeat, location, link.
const CORNER_ICON_RIGHT = ["right-1", "right-4", "right-7"] as const;

// Gate the repeat indicator on the event's duration, not its rendered pixel
// height: a true 15-minute event and one resized down to 15 minutes are laid
// out through different height paths that straddle a pixel threshold, so the
// same 15-minute event would show the icon in one case and hide it in the
// other. Duration is the same regardless of render path. 15 min is the minimum
// event length, so every recurring timed event qualifies.
const REPEAT_ICON_MIN_DURATION_MINUTES = 15;
const REPEAT_ICON_MIN_WIDTH = 40;

interface TimedEventCardProps {
  boxShadow?: CSSProperties["boxShadow"];
  /** Resolved by a list-level useCalendarLookup call, not fetched here. */
  calendarIdentity?: CalendarCardIdentity | null;
  displayMode: "draft" | "placeholder" | "saved";
  event: GridEvent;
  /** Calendar backgroundColor for focus chrome; null falls back to --text. */
  focusColor?: string | null;
  guestResponse?: GridGuestResponseState | null;
  isDecorative?: boolean;
  interactionAttributes?: Record<string, string | undefined>;
  isHidden?: boolean;
  isSelected?: boolean;
  motionMode: "dragging" | "idle" | "resizing";
  onBlur?: () => void;
  onEventKeyDown?: (event: GridEvent) => void;
  onFocus?: () => void;
  onMouseEnter?: (e: MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: (e: MouseEvent<HTMLDivElement>) => void;
  position: EventPosition;
}

const TimedEventCardBase = (
  {
    boxShadow,
    calendarIdentity = null,
    displayMode,
    event,
    focusColor = null,
    guestResponse = null,
    isDecorative = false,
    interactionAttributes,
    isHidden = false,
    isSelected = false,
    motionMode,
    onBlur,
    onEventKeyDown,
    onFocus,
    onMouseEnter,
    onMouseLeave,
    position,
  }: TimedEventCardProps,
  ref: ForwardedRef<HTMLDivElement>,
) => {
  const isDraft = displayMode === "draft";
  const isDragging = motionMode === "dragging";
  const isPlaceholder = displayMode === "placeholder";
  const isResizing = motionMode === "resizing";
  const isInPast = dayjs().isAfter(dayjs(event.endDate));
  const isRecurring = isRecurringEvent(event);
  const durationMinutes = dayjs(event.endDate).diff(
    dayjs(event.startDate),
    "minute",
  );
  const showRepeatIcon =
    !isHidden &&
    isRecurring &&
    !isPlaceholder &&
    durationMinutes >= REPEAT_ICON_MIN_DURATION_MINUTES &&
    position.width >= REPEAT_ICON_MIN_WIDTH;

  const showTimeLabel =
    !isHidden &&
    !event.isAllDay &&
    (isDraft || !isInPast) &&
    position.height >= MIN_EVENT_HEIGHT_FOR_TIME_LABEL &&
    position.width >= MIN_EVENT_WIDTH_FOR_TIME_LABEL;

  const showCornerIcons =
    !isHidden && !isPlaceholder && position.width >= REPEAT_ICON_MIN_WIDTH;
  const { conference, location, description } = event;
  const hasLink = useMemo(
    () => getEventLinks({ conference, location, description }).length > 0,
    [conference, location, description],
  );
  // A link icon marks every event with a meeting link or other URL.
  const showLinkIcon = showCornerIcons && hasLink;
  // A map pin marks every event with a place for a location (a URL as the
  // location gets the link icon instead); Space opens the menu that shows
  // the full location.
  const trimmedLocation = location?.trim() ?? "";
  const showLocationIcon =
    showCornerIcons &&
    Boolean(trimmedLocation) &&
    !/^https?:\/\//i.test(trimmedLocation);

  // Clamp the title against the height the label leaves behind, not the whole
  // card. Clamping against the full height lets a wrapping title occupy every
  // line the card has and shove the label past the card's clipped edge.
  const lineClamp = useMemo(
    () =>
      getLineClamp(
        position.height -
          (showTimeLabel ? GRID_EVENT_TIME_LABEL_LINE_HEIGHT : 0),
      ),
    [position.height, showTimeLabel],
  );

  const { base: baseColor } = useEventPalette(event.color, event.colorHex);
  // Draft fills use the same base as saved cards so the Week overlay matches
  // the form/context-menu swatch (and the eventual save). Draft vs saved is
  // carried by a light drop-shadow below — enough lift to read as a draft
  // without a heavy bottom shadow that obscures the end edge.
  const adjustFill = (fill: string) => {
    if (isDraft) return fill;
    if (isResizing || isDragging) return brighten(fill);
    if (isInPast) return pastEventFill(fill);
    return fill;
  };
  // isInPast is excluded here (falls through to adjustFill, i.e. the dimmed
  // fill) so a past event stays dimmed on hover instead of snapping to full
  // brightness. brighten(fill) is the palette's own hover step.
  const adjustHover = (fill: string) =>
    !isDraft && !isPlaceholder && !isResizing && !isInPast
      ? brighten(fill)
      : adjustFill(fill);
  const fill = eventCardFill(
    calendarIdentity,
    baseColor,
    adjustFill,
    adjustHover,
  );
  // Ring color follows --text so it contrasts with the page in both themes;
  // a fixed white ring vanished on the light theme's paper background. Pair
  // with a background halo so the ring stays visible on dark default fills.
  const contentColor = theme.getContrastText(fill.fillStops);
  const { focusedEdge, focusColorCss, edgeFocusShadow } = useGridEventEdgeFocus(
    event._id,
    focusColor,
    fill.fillStops,
    "vertical",
  );

  const eventStyle = gridEventCardStyle({
    boxShadow: joinGridEventBoxShadow(
      isSelected && GRID_EVENT_SIDEBAR_EDITING_BOX_SHADOW,
      boxShadow,
      edgeFocusShadow,
    ),
    fill,
    filter: isDraft ? "drop-shadow(0 1px 2px rgb(0 0 0 / 0.28))" : undefined,
    focusColorCss,
    guestResponse,
    isHidden,
    isPlaceholder,
    position,
  });

  const isCompactEvent = position.height <= COMPACT_EVENT_MAX_HEIGHT;

  const titleStyle: CSSProperties = {
    fontSize: isCompactEvent
      ? GRID_EVENT_TITLE_COMPACT_FONT_SIZE
      : GRID_EVENT_TITLE_FONT_SIZE,
    lineHeight: isCompactEvent
      ? GRID_EVENT_TITLE_COMPACT_LINE_HEIGHT
      : GRID_EVENT_TITLE_LINE_HEIGHT,
    minHeight: "3px",
    display: "-webkit-box",
    overflow: "hidden",
    // overflowWrap wraps at word boundaries and only breaks mid-word when a
    // single token (e.g. a long URL) can't fit; -webkit-line-clamp supplies
    // the trailing ellipsis itself, so text-overflow has no effect here.
    overflowWrap: "anywhere",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: lineClamp,
  };

  const timeLabelStyle: CSSProperties = {
    fontSize: GRID_EVENT_TIME_LABEL_FONT_SIZE,
    opacity: GRID_EVENT_TIME_LABEL_OPACITY,
    whiteSpace: "nowrap",
  };

  const eventTitle = event.title || "Untitled event";
  const timeRange =
    !event.isAllDay && event.startDate && event.endDate
      ? getGridCardTimesLabel(event.startDate, event.endDate, event.timeZone)
      : null;
  const recurringPrefix = isRecurring ? "Recurring " : "";
  const samplePrefix = event.isDemo ? "Sample " : "";
  const hiddenPrefix = isHidden ? "Hidden " : "";
  const guestResponsePrefix = guestResponseAccessiblePrefix(guestResponse);
  const labelSuffix = gridEventCardLabelSuffix({
    calendarIdentity,
    edgeNoun: "time",
    focusedEdge,
  });
  const baseAccessibleLabel = event.isAllDay
    ? `${recurringPrefix}All-day event: ${eventTitle}`
    : `${recurringPrefix}Timed event: ${eventTitle}, ${timeRange ?? "time not set"}`;
  const accessibleLabel = `${hiddenPrefix}${guestResponsePrefix}${samplePrefix}${baseAccessibleLabel}${labelSuffix}`;
  const screenReaderPrefix = `${guestResponsePrefix}${samplePrefix}${recurringPrefix}Timed event: `;

  const canDrag =
    !isHidden &&
    !isPlaceholder &&
    Boolean(interactionAttributes) &&
    interactionAttributes?.[GRID_EVENT_READ_ONLY_ATTRIBUTE] === undefined &&
    !event.isProviderManaged &&
    !event.isTimedMultiDayDisplay;

  return (
    <div
      {...(!isDecorative && {
        ...interactionAttributes,
        role: "button",
        "aria-label": isHidden ? accessibleLabel : undefined,
      })}
      inert={isDecorative || undefined}
      aria-hidden={isDecorative || undefined}
      data-grid-pointer-movable={canDrag || undefined}
      data-edge-focus={focusedEdge ?? undefined}
      ref={ref}
      tabIndex={isDecorative ? undefined : 0}
      title={isHidden ? event.title : undefined}
      className={gridEventCardClassName({
        focusedEdge,
        guestResponse,
        isDemo: event.isDemo,
        isHidden,
        isMerged: fill.mergedStops !== null,
        isSelected,
      })}
      style={eventStyle}
      onBlur={onBlur}
      onFocus={onFocus}
      onClick={
        isDecorative
          ? undefined
          : gridEventCardActivationClick(event, onEventKeyDown)
      }
      onKeyDown={
        isDecorative
          ? undefined
          : gridEventCardActivationKeyDown(event, onEventKeyDown)
      }
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {canDrag && <EventPointerGrips kind="timed" />}
      {!isHidden && calendarIdentity && !fill.mergedStops && (
        <CalendarAccentStripe identity={calendarIdentity} />
      )}
      {!isHidden && (
        <div
          className="flex flex-col flex-wrap items-start"
          style={{ color: contentColor }}
          {...{ [EVENT_CONTENT_ATTRIBUTE]: "true" }}
        >
          <span className="sr-only">{screenReaderPrefix}</span>
          <span style={titleStyle}>
            <EventTitleText title={event.title} />
            {!event.isAllDay && timeRange && showTimeLabel ? (
              <span className="sr-only">, </span>
            ) : null}
            {!event.isAllDay && timeRange && !showTimeLabel ? (
              <span className="sr-only">{`, ${timeRange}${labelSuffix}`}</span>
            ) : null}
          </span>
          {!event.isAllDay && timeRange && showTimeLabel ? (
            <span
              className="relative"
              {...{ [EVENT_TIME_LABEL_ATTRIBUTE]: "true" }}
              style={{ ...timeLabelStyle, zIndex: ZIndex.LAYER_3 }}
            >
              {timeRange}
              {labelSuffix ? (
                <span className="sr-only">{labelSuffix}</span>
              ) : null}
            </span>
          ) : null}
        </div>
      )}
      {!isHidden && labelSuffix && !timeRange ? (
        <span className="sr-only">{labelSuffix}</span>
      ) : null}
      {showLocationIcon && (
        <MapPinIcon
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0.5 ${CORNER_ICON_RIGHT[showRepeatIcon ? 1 : 0]}`}
          color={contentColor}
          size={10}
          weight="bold"
        />
      )}
      {showLinkIcon && (
        <LinkSimpleIcon
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0.5 ${CORNER_ICON_RIGHT[Number(showRepeatIcon) + Number(showLocationIcon)]}`}
          color={contentColor}
          size={10}
          weight="bold"
        />
      )}
      {showRepeatIcon && <EventRepeatIcon contentColor={contentColor} />}
    </div>
  );
};

export const TimedEventCard = forwardRef(TimedEventCardBase);
