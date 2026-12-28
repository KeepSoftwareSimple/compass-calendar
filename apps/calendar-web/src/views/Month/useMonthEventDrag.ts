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
import { noteModMoveThisOnlyUsed } from "@web/events/recurrence/mod-move-this-only-hint";
import { recurrenceScopeOpportunityActions } from "@web/events/recurrence/recurrence-scope-opportunity.store";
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
  monthDragDayDelta,
  monthDragMovedEvent,
  monthGridDateFromElement,
} from "@web/views/Month/month-event-drag.util";

// Backstop for a drop whose saved chip never shows up in this grid.
const LANDING_TIMEOUT_MS = 1500;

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

export type MonthDragPreview = {
  event: GridEvent;
  label: string;
  x: number;
  y: number;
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
};

export function useMonthEventDrag({
  gridRef,
  eventsById,
  enabled,
  onCreateRange,
  onNudgeApplied,
  onNudgeRolledBack,
}: {
  gridRef: RefObject<HTMLElement | null>;
  eventsById: ReadonlyMap<string, GridEvent>;
  enabled: boolean;
  onCreateRange?: (start: string, exclusiveEnd: string) => void;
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
  const createRangeRef = useRef(onCreateRange);
  createRangeRef.current = onCreateRange;
  const [dragDateRange, setDragDateRange] = useState<{
    start: string;
    last: string;
  }>();
  const detachWindowTrackingRef = useRef<(() => void) | null>(null);
  const suppressClickForId = useRef<string | null>(null);
  const [dropTargetDate, setDropTargetDate] = useState<string | null>(null);
  const [preview, setPreview] = useState<MonthDragPreview | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragSourceId, setDragSourceId] = useState<string | null>(null);
  // A press on a movable chip is held (before or after the drag threshold).
  // Escape can cancel it at either stage.
  const [isPointerSession, setIsPointerSession] = useState(false);

  const landingRef = useRef<Landing | null>(null);
  const endLanding = useCallback(() => {
    const landing = landingRef.current;
    if (!landing) return;
    landingRef.current = null;
    window.clearTimeout(landing.timer);
    setPreview(null);
    setDragSourceId(null);
  }, []);
  // Same commit as the saved chip's render, before paint.
  useLayoutEffect(() => {
    const landing = landingRef.current;
    if (!landing?.event._id) return;
    const event = eventsById.get(landing.event._id);
    if (!event || sameGridSchedule(event, landing.event)) endLanding();
  }, [endLanding, eventsById]);

  // `land` holds the faded source and the preview until the save renders.
  const resetDragUi = useCallback(
    (land?: GridEvent) => {
      document.documentElement.removeAttribute(GRID_POINTER_CURSOR);
      setDragDateRange(undefined);
      setDropTargetDate(null);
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
      setDragSourceId(null);
    },
    [endLanding],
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

    let suppressBlankClick = false;
    const hitDate = (event: PointerEvent) => {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      return hit && grid.contains(hit) ? monthGridDateFromElement(hit) : null;
    };
    const slot = (date: string) => ({
      date,
      key: date,
      minute: 0,
      row: "all-day" as const,
    });

    // Returns the moved event when a save started.
    const commitDrop = (
      session: ActiveDrag,
      targetDate: string,
      thisOnly: boolean,
    ): GridEvent | null => {
      if (blocked()) return null;
      if (!session.eventId || !session.event) {
        const start =
          targetDate < session.originDate ? targetDate : session.originDate;
        const last =
          targetDate > session.originDate ? targetDate : session.originDate;
        createRangeRef.current?.(start, shiftPointerDate(last, 1));
        return null;
      }
      const id = session.eventId;
      const original = eventsByIdRef.current.get(id);
      if (
        !original ||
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
        ? pointerEventSchedule({
            event: original,
            from: slot(session.originDate),
            to: slot(targetDate),
            edge: session.edge,
            zone: getEffectiveTimeZone(),
          })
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

      const targetDate = hitDate(event);
      let landed: GridEvent | null = null;
      if (session.didMove) {
        event.preventDefault();
        suppressClickForId.current = session.eventId;
        suppressBlankClick = !session.eventId;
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

      const dx = event.clientX - session.startX;
      const dy = event.clientY - session.startY;
      const distance = Math.hypot(dx, dy);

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
        setIsDragging(true);
        setDragSourceId(session.eventId);
        try {
          grid.setPointerCapture(event.pointerId);
        } catch {
          // Pointer may already be released in tests.
        }
      }

      event.preventDefault();
      const targetDate = hitDate(event);
      setDropTargetDate(targetDate);
      if (!targetDate) {
        setDragDateRange(undefined);
        setPreview(null);
      } else if (!session.event || session.edge) {
        const schedule = session.event
          ? pointerEventSchedule({
              event: session.event,
              from: slot(session.originDate),
              to: slot(targetDate),
              edge: session.edge,
              zone: getEffectiveTimeZone(),
            })
          : null;
        const start =
          schedule?.startDate ??
          (targetDate < session.originDate ? targetDate : session.originDate);
        const end = schedule?.endDate
          ? shiftPointerDate(schedule.endDate, -1)
          : targetDate > session.originDate
            ? targetDate
            : session.originDate;
        setDragDateRange({ start, last: end });
      } else {
        setPreview({
          event: session.event,
          label: session.event.title ?? "",
          x: event.clientX,
          y: event.clientY,
        });
      }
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

    const onBlur = () => {
      const session = sessionRef.current;
      if (session) {
        suppressClickForId.current = session.eventId;
        suppressBlankClick = !session.eventId;
        cancelDrag();
        detachWindowTracking();
        releaseCapture(session.pointerId);
      }
    };
    const trapBlankClick = (event: MouseEvent) => {
      if (!suppressBlankClick || !event.detail) return;
      suppressBlankClick = false;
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
      suppressBlankClick = false;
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
      if (!originDate) return;
      const grip = event.target
        .closest(`[${GRID_POINTER_GRIP}]`)
        ?.getAttribute(GRID_POINTER_GRIP);
      const edge =
        eventModel?.isAllDay && (grip === "start" || grip === "end")
          ? grip
          : undefined;

      // A new press starts a fresh gesture: drop a click suppression left by
      // a cancelled drag whose release never produced a click.
      suppressClickForId.current = null;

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
      };
      setIsPointerSession(true);
      attachWindowTracking();
    };

    grid.addEventListener("pointerdown", onPointerDown);
    grid.addEventListener("click", trapBlankClick, true);
    window.addEventListener("blur", onBlur);
    return () => {
      grid.removeEventListener("pointerdown", onPointerDown);
      grid.removeEventListener("click", trapBlankClick, true);
      window.removeEventListener("blur", onBlur);
      detachWindowTracking();
      detachWindowTrackingRef.current = null;
      document.documentElement.removeAttribute(GRID_POINTER_CURSOR);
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
    dragDateRange,
    dropTargetDate,
    preview,
    isDragging,
    isPointerSession,
  };
}
