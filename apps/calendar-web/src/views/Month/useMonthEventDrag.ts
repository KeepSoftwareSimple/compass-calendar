import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  isGridEventInteractionReadOnly,
  isGridEventScheduleLocked,
  useCalendarLookup,
} from "@web/calendars/useCalendarLookup";
import { type GridEvent } from "@web/common/types/web.event.types";
import { refocusEventElement } from "@web/common/utils/event/event.util";
import { useUpdateEvent } from "@web/events/mutations/useUpdateEvent";
import { recurrenceScopeOpportunityActions } from "@web/events/recurrence/recurrence-scope-opportunity.store";
import {
  GRID_EVENT_READ_ONLY_ATTRIBUTE,
  MONTH_INTERACTION_EVENT_ID_ATTRIBUTE,
} from "@web/grid/interaction/view-event-registry";
import {
  MONTH_EVENT_DRAG_THRESHOLD_PX,
  monthDragDayDelta,
  monthDragMovedEvent,
  monthGridDateFromElement,
} from "@web/views/Month/month-event-drag.util";

export type MonthDragPreview = {
  label: string;
  x: number;
  y: number;
};

type ActiveDrag = {
  event: GridEvent;
  eventId: string;
  originDate: string;
  pointerId: number;
  startX: number;
  startY: number;
  didMove: boolean;
};

export function useMonthEventDrag({
  gridRef,
  eventsById,
  enabled,
  onNudgeApplied,
  onNudgeRolledBack,
}: {
  gridRef: RefObject<HTMLElement | null>;
  eventsById: ReadonlyMap<string, GridEvent>;
  enabled: boolean;
  onNudgeApplied: (event: GridEvent) => void;
  onNudgeRolledBack: (original: GridEvent, moved: GridEvent) => void;
}) {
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
  const dropTargetRef = useRef<string | null>(null);
  const detachWindowTrackingRef = useRef<(() => void) | null>(null);
  const suppressClickForId = useRef<string | null>(null);
  const [dropTargetDate, setDropTargetDate] = useState<string | null>(null);
  const [preview, setPreview] = useState<MonthDragPreview | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragSourceId, setDragSourceId] = useState<string | null>(null);
  // A press on a movable chip is held (before or after the drag threshold).
  // Escape can cancel it at either stage.
  const [isPointerSession, setIsPointerSession] = useState(false);

  const resetDragUi = useCallback(() => {
    dropTargetRef.current = null;
    setDropTargetDate(null);
    setPreview(null);
    setIsDragging(false);
    setDragSourceId(null);
  }, []);

  const cancelDrag = useCallback(() => {
    sessionRef.current = null;
    setIsPointerSession(false);
    resetDragUi();
  }, [resetDragUi]);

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

  const consumeClick = useCallback((eventId: string) => {
    if (suppressClickForId.current !== eventId) return false;
    suppressClickForId.current = null;
    return true;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const grid = gridRef.current;
    if (!grid) return;

    let trackingOnWindow = false;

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

    const detachWindowTracking = () => {
      if (!trackingOnWindow) return;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      trackingOnWindow = false;
    };

    const commitDrop = (session: ActiveDrag, targetDate: string) => {
      const days = monthDragDayDelta(session.originDate, targetDate);
      const moved = monthDragMovedEvent(session.event, days);
      if (!moved) return;

      const original = session.event;
      suppressClickForId.current = session.eventId;
      let started = true;
      started = updateEventRef.current(
        { event: moved, scopeAsk: "deferred" },
        true,
        {
          onOptimisticApplied: () => {
            queueMicrotask(() => {
              if (started) onNudgeAppliedRef.current(moved);
              refocusEventElement(session.eventId);
            });
          },
          onOptimisticRollback: () =>
            onNudgeRolledBackRef.current(original, moved),
        },
      );
      if (started) {
        // Keyboard nudges settle on Shift release; a drag drop is one gesture.
        recurrenceScopeOpportunityActions.settle();
      }
    };

    const finishPointer = (event: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      const targetDate =
        dropTargetRef.current ??
        monthGridDateFromElement(
          document.elementFromPoint(event.clientX, event.clientY),
        ) ??
        session.originDate;

      if (session.didMove) {
        event.preventDefault();
        commitDrop(session, targetDate);
      }

      sessionRef.current = null;
      setIsPointerSession(false);
      resetDragUi();
      detachWindowTracking();
      releaseCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      const dx = event.clientX - session.startX;
      const dy = event.clientY - session.startY;
      const distance = Math.hypot(dx, dy);

      if (!session.didMove) {
        if (distance < MONTH_EVENT_DRAG_THRESHOLD_PX) return;
        session.didMove = true;
        setIsDragging(true);
        setDragSourceId(session.eventId);
        try {
          grid.setPointerCapture(event.pointerId);
        } catch {
          // Pointer may already be released in tests.
        }
      }

      event.preventDefault();
      const targetDate =
        monthGridDateFromElement(
          document.elementFromPoint(event.clientX, event.clientY),
        ) ?? session.originDate;
      dropTargetRef.current = targetDate;
      setDropTargetDate(targetDate);
      setPreview({
        label: session.event.title || "Untitled event",
        x: event.clientX,
        y: event.clientY,
      });
    };

    const onPointerUp = (event: PointerEvent) => {
      finishPointer(event);
    };

    const onPointerCancel = (event: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;
      if (session.didMove) {
        // The browser may still fire a click on release; don't open the event.
        suppressClickForId.current = session.eventId;
      }
      cancelDrag();
      detachWindowTracking();
      releaseCapture(event.pointerId);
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
      if (event.button !== 0) return;
      if (event.pointerType === "touch") return;
      if (!grid.contains(event.target as Node)) return;

      const eventId = resolveEventId(event.target);
      if (!eventId) return;

      const eventModel = eventsByIdRef.current.get(eventId);
      if (!eventModel?._id) return;
      if (isGridEventInteractionReadOnly(calendarLookupRef.current, eventModel))
        return;
      if (isGridEventScheduleLocked(calendarLookupRef.current, eventModel))
        return;

      const originDate = monthGridDateFromElement(event.target as Element);
      if (!originDate) return;

      // A new press starts a fresh gesture: drop a click suppression left by
      // a cancelled drag whose release never produced a click.
      suppressClickForId.current = null;

      // A second press while one is held (another button or pointer) replaces
      // it; release the old capture first.
      const previous = sessionRef.current;
      if (previous) releaseCapture(previous.pointerId);

      sessionRef.current = {
        event: eventModel,
        eventId,
        originDate,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        didMove: false,
      };
      setIsPointerSession(true);
      attachWindowTracking();
    };

    grid.addEventListener("pointerdown", onPointerDown);
    return () => {
      grid.removeEventListener("pointerdown", onPointerDown);
      detachWindowTracking();
      detachWindowTrackingRef.current = null;
      const session = sessionRef.current;
      if (session) releaseCapture(session.pointerId);
      sessionRef.current = null;
    };
  }, [cancelDrag, enabled, gridRef, releaseCapture, resetDragUi]);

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
    suppressClickForId.current = session.eventId;
    cancelDrag();
    detachWindowTrackingRef.current?.();
    releaseCapture(session.pointerId);
  }, [cancelDrag, releaseCapture]);

  return {
    cancelActiveDrag,
    consumeClick,
    dragSourceId,
    dropTargetDate,
    preview,
    isDragging,
    isPointerSession,
  };
}
