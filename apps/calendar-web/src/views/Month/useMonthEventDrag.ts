import { useQueryClient } from "@tanstack/react-query";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { isRecurringEvent } from "@core/util/event/event.util";
import { isWriteLockedAtIntent } from "@web/billing/billing-write-lock";
import {
  isGridEventInteractionReadOnly,
  isGridEventScheduleLocked,
  useCalendarLookup,
} from "@web/calendars/useCalendarLookup";
import { type GridEvent } from "@web/common/types/web.event.types";
import { refocusEventElement } from "@web/common/utils/event/event.util";
import { showErrorToast } from "@web/common/utils/toast/error-toast.util";
import { useUpdateEvent } from "@web/events/mutations/useUpdateEvent";
import { findEventInCache } from "@web/events/queries/event.query.cache";
import { eventToGridEvent } from "@web/events/queries/event.view-model";
import { noteModMoveThisOnlyUsed } from "@web/events/recurrence/mod-move-this-only-hint";
import { recurrenceScopeOpportunityActions } from "@web/events/recurrence/recurrence-scope-opportunity.store";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { draftActions, useDraftStore } from "@web/events/stores/draft.store";
import { isUntouchedGridDraft } from "@web/events/stores/untouched-draft";
import {
  GRID_POINTER_CURSOR,
  GRID_POINTER_GRIP,
} from "@web/grid/interaction/grid-pointer-geometry";
import { sameGridSchedule } from "@web/grid/interaction/grid-schedule-match";
import {
  type PointerResizeEdge,
  pointerEventSchedule,
  shiftPointerDate,
} from "@web/grid/interaction/pointer-schedule";
import {
  GRID_EVENT_READ_ONLY_ATTRIBUTE,
  MONTH_INTERACTION_EVENT_ID_ATTRIBUTE,
} from "@web/grid/interaction/view-event-registry";
import { isAppLocked } from "@web/shortcuts/app-lock";
import { isFloatingLayerOpen } from "@web/shortcuts/floating-layer";
import { isModKeyHeld } from "@web/shortcuts/keyboard-modifiers.util";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import {
  MONTH_EVENT_DRAG_THRESHOLD_PX,
  MONTH_GRID_DATE_ATTRIBUTE,
  type MonthDayRange,
  monthDragDayDelta,
  monthDragMovedEvent,
  monthEventDays,
  monthGridDateFromElement,
} from "@web/views/Month/month-event-drag.util";

// Backstop for a drop whose saved chip never shows up in this grid.
const LANDING_TIMEOUT_MS = 1500;
// Holding a moved event at the left or right edge turns the month (as Week).
const PAGE_ZONE = 24;
const PAGE_DWELL_MS = 550;
// The day cell's side padding (px-1.5).
const CHIP_INSET = 6;

// The days a drop would cover, and every chip of the event being dragged.
// Set straight on the DOM, like the linked hover: a drag crosses many days,
// and re-rendering the month for each one is what made it stutter.
export const MONTH_DROP_DAY_ATTRIBUTE = "data-month-drop-day";
export const MONTH_DRAG_SOURCE_ATTRIBUTE = "data-month-drag-source";

// A dropped event waiting for its saved chip to render on the drop day. The
// faded source and the preview stay until then, so the chip never flashes
// back to the day it was picked up from.
type Landing = { event: GridEvent; timer: number };

// An open draft with edits keeps the grid still so they aren't lost; one with
// nothing to lose closes once a drag starts (same as Week and Day).
const holdsDraftEdits = () => {
  const { gridDraft } = useDraftStore.getState();
  return Boolean(gridDraft && !isUntouchedGridDraft(gridDraft));
};

const blocked = () =>
  isWriteLockedAtIntent() ||
  isAppLocked() ||
  isFloatingLayerOpen() ||
  holdsDraftEdits();

type Bar = { date: string; left: number; top: number; width: number };

export type MonthDragPreview = {
  event: GridEvent;
  /** The picked-up chip's size: a moved chip keeps it and follows the mouse. */
  width: number;
  height: number;
  /** A resized event is drawn at its new length instead, one bar per week. */
  bars?: Bar[];
};

type ActiveDrag = {
  event?: GridEvent;
  eventId: string | null;
  edge?: PointerResizeEdge;
  originDate: string;
  pointerId: number;
  startX: number;
  startY: number;
  didMove: boolean;
  // Mod held at pickup: change only this occurrence, with no series ask.
  thisOnly: boolean;
  // The picked-up chip, and where on it the mouse went down.
  chip: DOMRect;
  // The chip's place inside its day, so a resized bar stays in its lane.
  offset: { left: number; right: number; top: number };
  days: MonthDayRange | null;
  repositorySource: ReturnType<typeof useEventRepositorySource>;
};

export function useMonthEventDrag({
  gridRef,
  eventsById,
  enabled,
  onCreateRange,
  onNudgeApplied,
  onNudgeRolledBack,
  onPage,
}: {
  gridRef: RefObject<HTMLElement | null>;
  eventsById: ReadonlyMap<string, GridEvent>;
  enabled: boolean;
  onCreateRange?: (start: string, exclusiveEnd: string) => void;
  onNudgeApplied: (event: GridEvent) => void;
  onNudgeRolledBack: (original: GridEvent, moved: GridEvent) => void;
  onPage?: (direction: 1 | -1) => void;
}) {
  const queryClient = useQueryClient();
  const repositorySource = useEventRepositorySource();
  const repositorySourceRef = useRef(repositorySource);
  repositorySourceRef.current = repositorySource;
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;
  const calendarLookup = useCalendarLookup();
  const updateEvent = useUpdateEvent();
  const eventsByIdRef = useRef(eventsById);
  eventsByIdRef.current = eventsById;
  const calendarLookupRef = useRef(calendarLookup);
  calendarLookupRef.current = calendarLookup;
  const onNudgeAppliedRef = useRef(onNudgeApplied);
  onNudgeAppliedRef.current = onNudgeApplied;
  const onNudgeRolledBackRef = useRef(onNudgeRolledBack);
  onNudgeRolledBackRef.current = onNudgeRolledBack;
  const updateEventRef = useRef(updateEvent);
  updateEventRef.current = updateEvent;
  const sessionRef = useRef<ActiveDrag | null>(null);
  const createRangeRef = useRef(onCreateRange);
  createRangeRef.current = onCreateRange;
  const detachWindowTrackingRef = useRef<(() => void) | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const pointRef = useRef<{ x: number; y: number } | null>(null);
  // Aims the live drag at the day under the mouse; set by the effect below.
  const aimRef = useRef<() => void>(() => {});
  const dropDaysRef = useRef("");
  const [preview, setPreview] = useState<MonthDragPreview | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  // A press on a movable chip is held (before or after the drag threshold).
  // Escape can cancel it at either stage.
  const [isPointerSession, setIsPointerSession] = useState(false);

  const markDropDays = useCallback(
    (days: MonthDayRange | null) => {
      const key = days ? `${days.first}/${days.last}` : "";
      if (key === dropDaysRef.current) return;
      dropDaysRef.current = key;
      for (const cell of gridRef.current?.querySelectorAll(
        `[${MONTH_GRID_DATE_ATTRIBUTE}]`,
      ) ?? []) {
        const date = cell.getAttribute(MONTH_GRID_DATE_ATTRIBUTE) ?? "";
        cell.toggleAttribute(
          MONTH_DROP_DAY_ATTRIBUTE,
          Boolean(days && date >= days.first && date <= days.last),
        );
      }
    },
    [gridRef],
  );
  const markSource = useCallback(
    (eventId: string | null) => {
      for (const chip of gridRef.current?.querySelectorAll(
        `[${MONTH_INTERACTION_EVENT_ID_ATTRIBUTE}]`,
      ) ?? []) {
        chip.toggleAttribute(
          MONTH_DRAG_SOURCE_ATTRIBUTE,
          chip.getAttribute(MONTH_INTERACTION_EVENT_ID_ATTRIBUTE) === eventId,
        );
      }
    },
    [gridRef],
  );
  // The moved chip stays under the mouse at the spot it was picked up by.
  const placePreview = useCallback(() => {
    const session = sessionRef.current;
    const point = pointRef.current;
    if (!previewRef.current || !session || !point) return;
    const x = session.chip.left + point.x - session.startX;
    const y = session.chip.top + point.y - session.startY;
    previewRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }, []);

  const landingRef = useRef<Landing | null>(null);
  const endLanding = useCallback(() => {
    const landing = landingRef.current;
    if (!landing) return;
    landingRef.current = null;
    window.clearTimeout(landing.timer);
    setPreview(null);
    markSource(null);
  }, [markSource]);
  // Same commit as the saved chip's render, before paint.
  useLayoutEffect(() => {
    const landing = landingRef.current;
    if (!landing?.event._id) return;
    const event = eventsById.get(landing.event._id);
    if (!event || sameGridSchedule(event, landing.event)) endLanding();
  }, [endLanding, eventsById]);
  // The chip appears, or the grid renders other days or events, mid-drag:
  // put the chip and the marks back in step before the next paint.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-aim on a new grid.
  useLayoutEffect(() => {
    const session = sessionRef.current;
    if (!session?.didMove) return;
    placePreview();
    markSource(session.eventId);
    dropDaysRef.current = "";
    aimRef.current();
  }, [eventsById, isDragging, markSource, placePreview]);

  // `land` holds the faded source and the preview until the save renders.
  const resetDragUi = useCallback(
    (land?: GridEvent) => {
      document.documentElement.removeAttribute(GRID_POINTER_CURSOR);
      markDropDays(null);
      setIsDragging(false);
      endLanding();
      if (land) {
        landingRef.current = {
          event: land,
          timer: window.setTimeout(endLanding, LANDING_TIMEOUT_MS),
        };
        return;
      }
      setPreview(null);
      markSource(null);
    },
    [endLanding, markDropDays, markSource],
  );

  const cancelDrag = useCallback(() => {
    sessionRef.current = null;
    setIsPointerSession(false);
    resetDragUi();
  }, [resetDragUi]);
  const endLandingRef = useRef(endLanding);
  endLandingRef.current = endLanding;

  const releaseCapture = useCallback(
    (pointerId: number) => {
      const grid = gridRef.current;
      if (
        grid &&
        typeof grid.hasPointerCapture === "function" &&
        grid.hasPointerCapture(pointerId)
      ) {
        grid.releasePointerCapture(pointerId);
      }
    },
    [gridRef],
  );

  // The click a finished or cancelled drag leaves behind must not open the
  // event or the day under it.
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    const grid = gridRef.current;
    if (!grid) return;

    let trackingOnWindow = false;
    let pageTimer = 0;
    let pageDirection: 1 | -1 | null = null;

    const resolveEventId = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null;
      const element = target.closest(
        `[${MONTH_INTERACTION_EVENT_ID_ATTRIBUTE}]`,
      );
      if (!(element instanceof HTMLElement)) return null;
      const readOnly = element.hasAttribute(GRID_EVENT_READ_ONLY_ATTRIBUTE);
      const eventId = element.getAttribute(
        MONTH_INTERACTION_EVENT_ID_ATTRIBUTE,
      );
      if (!eventId || readOnly) return null;
      return eventId;
    };

    const stopPaging = () => {
      window.clearTimeout(pageTimer);
      pageDirection = null;
    };
    const updatePaging = (point: { x: number; y: number }) => {
      const session = sessionRef.current;
      const box = grid.getBoundingClientRect();
      const inRow = point.y >= box.top && point.y < box.bottom;
      const direction =
        !session?.event || session.edge || !onPageRef.current || !inRow
          ? null
          : point.x <= box.left + PAGE_ZONE
            ? -1
            : point.x >= box.right - PAGE_ZONE
              ? 1
              : null;
      if (direction === pageDirection) return;
      stopPaging();
      if (!direction) return;
      pageDirection = direction;
      const turn = () => {
        if (!sessionRef.current || blocked()) return;
        onPageRef.current?.(direction);
        pageTimer = window.setTimeout(turn, PAGE_DWELL_MS * 2);
      };
      pageTimer = window.setTimeout(turn, PAGE_DWELL_MS);
    };

    const detachWindowTracking = () => {
      stopPaging();
      if (!trackingOnWindow) return;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      trackingOnWindow = false;
    };

    const hitDate = ({ x, y }: { x: number; y: number }) => {
      const hit = document.elementFromPoint(x, y);
      return hit && grid.contains(hit) ? monthGridDateFromElement(hit) : null;
    };
    const slot = (date: string) => ({
      date,
      key: date,
      minute: 0,
      row: "all-day" as const,
    });
    const resized = (session: ActiveDrag, event: GridEvent, date: string) =>
      pointerEventSchedule({
        event,
        from: slot(session.originDate),
        to: slot(date),
        edge: session.edge,
        zone: getEffectiveTimeZone(),
      });
    const createDays = (origin: string, date: string): MonthDayRange =>
      date < origin
        ? { first: date, last: origin }
        : { first: origin, last: date };

    // One bar per visible week, in the lane the event was picked up from.
    const resizeBars = (session: ActiveDrag, days: MonthDayRange): Bar[] => {
      const bars: Bar[] = [];
      const { left, right, top } = session.offset;
      for (const row of grid.querySelectorAll("tr")) {
        const cells = [
          ...row.querySelectorAll(`[${MONTH_GRID_DATE_ATTRIBUTE}]`),
        ].filter((cell) => {
          const date = cell.getAttribute(MONTH_GRID_DATE_ATTRIBUTE) ?? "";
          return date >= days.first && date <= days.last;
        });
        const first = cells[0]?.getBoundingClientRect();
        const last = cells.at(-1)?.getBoundingClientRect();
        if (!first || !last) continue;
        bars.push({
          date: cells[0]?.getAttribute(MONTH_GRID_DATE_ATTRIBUTE) ?? "",
          left: first.left + left,
          top: first.top + top,
          width: last.right - right - first.left - left,
        });
      }
      return bars;
    };

    const aim = () => {
      const session = sessionRef.current;
      const point = pointRef.current;
      if (!session?.didMove || !point) return;
      const date = hitDate(point);
      if (!date) {
        // A resize keeps its last length when the mouse strays off the grid.
        if (!session.edge) markDropDays(null);
        return;
      }
      if (!session.event) {
        markDropDays(createDays(session.originDate, date));
        return;
      }
      if (session.edge) {
        const schedule = resized(session, session.event, date);
        const days = schedule && monthEventDays(schedule);
        if (!days) return;
        const before = dropDaysRef.current;
        markDropDays(days);
        if (before !== dropDaysRef.current)
          setPreview({
            event: session.event,
            width: session.chip.width,
            height: session.chip.height,
            bars: resizeBars(session, days),
          });
        return;
      }
      const delta = monthDragDayDelta(session.originDate, date);
      markDropDays(
        session.days && {
          first: shiftPointerDate(session.days.first, delta),
          last: shiftPointerDate(session.days.last, delta),
        },
      );
    };
    aimRef.current = aim;

    // Returns the moved event when a save started.
    const commitDrop = (
      session: ActiveDrag,
      targetDate: string,
      thisOnly: boolean,
    ): GridEvent | null => {
      if (blocked()) return null;
      if (!session.eventId || !session.event) {
        const { first, last } = createDays(session.originDate, targetDate);
        createRangeRef.current?.(first, shiftPointerDate(last, 1));
        return null;
      }
      const id = session.eventId;
      let original = eventsByIdRef.current.get(id);
      if (!original) {
        // After turning the month the event is off the grid; read its current
        // entity instead of trusting the copy from pickup.
        const cached = findEventInCache(
          queryClient,
          id,
          session.repositorySource,
        );
        if (cached) original = eventToGridEvent(cached);
      }
      if (
        !original ||
        session.repositorySource !== repositorySourceRef.current ||
        isGridEventScheduleLocked(calendarLookupRef.current, original)
      )
        return null;
      // A refetch mid-drag can rewrite the same times in the event's own
      // zone; only a real change elsewhere stops the drop, and never silently.
      if (!sameGridSchedule(original, session.event)) {
        showErrorToast("This event changed while you were moving it.");
        return null;
      }
      const days = monthDragDayDelta(session.originDate, targetDate);
      const moved = session.edge
        ? resized(session, original, targetDate)
        : monthDragMovedEvent(original, days);
      if (!moved || sameGridSchedule(moved, original)) return null;
      let started = true;
      started = updateEventRef.current(
        { event: moved, scopeAsk: thisOnly ? "skip" : "deferred" },
        true,
        {
          onOptimisticApplied: () => {
            queueMicrotask(() => {
              if (started) onNudgeAppliedRef.current(moved);
              refocusEventElement(id);
            });
          },
          onOptimisticRollback: () => {
            endLandingRef.current();
            onNudgeRolledBackRef.current(original, moved);
          },
        },
      );
      if (!started) return null;
      // Keyboard nudges settle on Shift release; a drag drop is one gesture.
      recurrenceScopeOpportunityActions.settle();
      if (thisOnly && isRecurringEvent(original)) noteModMoveThisOnlyUsed();
      return moved;
    };

    const finishPointer = (event: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      const targetDate = hitDate({ x: event.clientX, y: event.clientY });
      let landed: GridEvent | null = null;
      if (session.didMove) {
        event.preventDefault();
        suppressClickRef.current = true;
        if (targetDate)
          landed = commitDrop(
            session,
            targetDate,
            session.thisOnly || isModKeyHeld(event),
          );
      }

      sessionRef.current = null;
      setIsPointerSession(false);
      resetDragUi(landed ?? undefined);
      detachWindowTracking();
      releaseCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      const point = { x: event.clientX, y: event.clientY };
      pointRef.current = point;
      const distance = Math.hypot(
        point.x - session.startX,
        point.y - session.startY,
      );

      if (!session.didMove) {
        if (distance < MONTH_EVENT_DRAG_THRESHOLD_PX) return;
        // The form commits a typed field on blur, which lands after the
        // press: check again for edits before the drag closes the draft.
        if (holdsDraftEdits()) {
          cancelDrag();
          detachWindowTracking();
          return;
        }
        session.didMove = true;
        if (useDraftStore.getState().gridDraft) draftActions.discard();
        if (session.event)
          document.documentElement.setAttribute(
            GRID_POINTER_CURSOR,
            session.edge ? "ew-resize" : "grabbing",
          );
        window.getSelection()?.removeAllRanges();
        setIsDragging(true);
        markSource(session.eventId);
        if (session.event && !session.edge)
          setPreview({
            event: session.event,
            width: session.chip.width,
            height: session.chip.height,
          });
        try {
          grid.setPointerCapture(event.pointerId);
        } catch {
          // Pointer may already be released in tests.
        }
      }

      event.preventDefault();
      placePreview();
      aim();
      updatePaging(point);
    };

    const onPointerUp = (event: PointerEvent) => {
      finishPointer(event);
    };

    const onPointerCancel = (event: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;
      if (session.didMove) suppressClickRef.current = true;
      cancelDrag();
      detachWindowTracking();
      releaseCapture(event.pointerId);
    };

    const onBlur = () => {
      const session = sessionRef.current;
      if (session) {
        suppressClickRef.current = true;
        cancelDrag();
        detachWindowTracking();
        releaseCapture(session.pointerId);
      }
    };
    const trapClick = (event: MouseEvent) => {
      if (!suppressClickRef.current || !event.detail) return;
      suppressClickRef.current = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const attachWindowTracking = () => {
      if (trackingOnWindow) return;
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
      trackingOnWindow = true;
    };
    detachWindowTrackingRef.current = detachWindowTracking;

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.altKey || event.shiftKey) return;
      // Mod only means something on an event: "this occurrence only".
      const thisOnly = isModKeyHeld(event);
      // A new press starts fresh: drop a suppression left by a cancelled drag
      // whose release never produced a click.
      suppressClickRef.current = false;
      if (blocked()) return;
      if (event.pointerType === "touch") return;
      if (!grid.contains(event.target as Node)) return;

      if (!(event.target instanceof Element)) return;
      const eventId = resolveEventId(event.target);
      const eventModel = eventId
        ? eventsByIdRef.current.get(eventId)
        : undefined;
      if (thisOnly && !eventId) return;
      if (eventId) {
        if (
          !eventModel?._id ||
          isGridEventInteractionReadOnly(
            calendarLookupRef.current,
            eventModel,
          ) ||
          isGridEventScheduleLocked(calendarLookupRef.current, eventModel)
        )
          return;
      } else if (
        !createRangeRef.current ||
        event.target.closest("button, a, input, [role=button]")
      ) {
        return;
      }
      const originDate = monthGridDateFromElement(event.target);
      const cell = event.target.closest(`[${MONTH_GRID_DATE_ATTRIBUTE}]`);
      if (!originDate || !cell) return;
      const cellBox = cell.getBoundingClientRect();
      const chip = (
        event.target.closest(`[${MONTH_INTERACTION_EVENT_ID_ATTRIBUTE}]`) ??
        cell
      ).getBoundingClientRect();
      const grip = event.target
        .closest(`[${GRID_POINTER_GRIP}]`)
        ?.getAttribute(GRID_POINTER_GRIP);
      const edge =
        eventModel?.isAllDay && (grip === "start" || grip === "end")
          ? grip
          : undefined;

      // A second press while one is held (another button or pointer) replaces
      // it; release the old capture first.
      const previous = sessionRef.current;
      if (previous) releaseCapture(previous.pointerId);
      endLandingRef.current();

      sessionRef.current = {
        event: eventModel,
        eventId,
        edge,
        originDate,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        didMove: false,
        thisOnly,
        chip,
        offset: {
          // Loose ends sit this far inside the day, joined ones reach past it.
          left: Math.max(CHIP_INSET, chip.left - cellBox.left),
          right: Math.max(CHIP_INSET, cellBox.right - chip.right),
          top: chip.top - cellBox.top,
        },
        days: eventModel ? monthEventDays(eventModel) : null,
        repositorySource: repositorySourceRef.current,
      };
      pointRef.current = { x: event.clientX, y: event.clientY };
      setIsPointerSession(true);
      attachWindowTracking();
    };

    grid.addEventListener("pointerdown", onPointerDown);
    grid.addEventListener("click", trapClick, true);
    window.addEventListener("blur", onBlur);
    return () => {
      grid.removeEventListener("pointerdown", onPointerDown);
      grid.removeEventListener("click", trapClick, true);
      window.removeEventListener("blur", onBlur);
      detachWindowTracking();
      detachWindowTrackingRef.current = null;
      document.documentElement.removeAttribute(GRID_POINTER_CURSOR);
      const session = sessionRef.current;
      if (session) releaseCapture(session.pointerId);
      sessionRef.current = null;
    };
  }, [
    cancelDrag,
    enabled,
    gridRef,
    markDropDays,
    markSource,
    placePreview,
    queryClient,
    releaseCapture,
    resetDragUi,
  ]);

  // Unmount or disable mid-press: don't leave stale drag UI behind.
  useEffect(() => {
    if (enabled) return;
    if (!sessionRef.current && !isPointerSession) return;
    cancelDrag();
  }, [cancelDrag, enabled, isPointerSession]);

  const cancelActiveDrag = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    // Escape cancels the whole press, including before the drag threshold:
    // the click that may follow the release must not open the event either.
    suppressClickRef.current = true;
    cancelDrag();
    detachWindowTrackingRef.current?.();
    releaseCapture(session.pointerId);
  }, [cancelDrag, releaseCapture]);

  return {
    cancelActiveDrag,
    preview,
    previewRef,
    isDragging,
    isPointerSession,
  };
}
