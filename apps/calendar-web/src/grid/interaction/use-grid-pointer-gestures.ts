import { useQueryClient } from "@tanstack/react-query";
import { type RefObject, useEffect, useRef, useState } from "react";
import { type CalendarId } from "@core/types/domain-primitives";
import { isRecurringEvent } from "@core/util/event/event.util";
import { isPickingAvailability } from "@web/availability/availability.store";
import { isWriteLockedAtIntent } from "@web/billing/billing-write-lock";
import {
  isGridEventScheduleLocked,
  useCalendarLookup,
} from "@web/calendars/useCalendarLookup";
import { type GridEvent } from "@web/common/types/web.event.types";
import { refocusEventElement } from "@web/common/utils/event/event.util";
import { useUpdateEvent } from "@web/events/mutations/useUpdateEvent";
import { findEventInCache } from "@web/events/queries/event.query.cache";
import { eventToGridEvent } from "@web/events/queries/event.view-model";
import { noteModMoveThisOnlyUsed } from "@web/events/recurrence/mod-move-this-only-hint";
import { recurrenceScopeOpportunityActions } from "@web/events/recurrence/recurrence-scope-opportunity.store";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { useDraftStore } from "@web/events/stores/draft.store";
import {
  type ColumnBox,
  GRID_POINTER_CURSOR,
  GRID_POINTER_GRIP,
  gridPointerGeometry,
  type Point,
} from "@web/grid/interaction/grid-pointer-geometry";
import {
  type GridPointerSlot,
  type PointerResizeEdge,
  pointerCreateRange,
  pointerEventSchedule,
  shiftPointerDate,
} from "@web/grid/interaction/pointer-schedule";
import {
  calendarEventIdElementSelector,
  GRID_EVENT_READ_ONLY_ATTRIBUTE,
  readCalendarEventIdFromElement,
} from "@web/grid/interaction/view-event-registry";
import { isAppLocked } from "@web/shortcuts/app-lock";
import { isModKeyHeld } from "@web/shortcuts/keyboard-modifiers.util";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { gridPointerTargetFromEvent } from "@web/views/Week/pointer-intent/grid-pointer-target";

const DRAG_THRESHOLD = 6;
const SCROLL_ZONE = 38;
const PAGE_ZONE = 24;
const PAGE_DWELL_MS = 550;
const pointOf = (e: MouseEvent): Point => ({ x: e.clientX, y: e.clientY });

export function gesturePointerCursor(gesture: {
  edge?: PointerResizeEdge;
  from: Pick<GridPointerSlot, "row">;
  source?: unknown;
}): "grabbing" | "ns-resize" | "ew-resize" | null {
  if (gesture.edge)
    return gesture.from.row === "all-day" ? "ew-resize" : "ns-resize";
  return gesture.source ? "grabbing" : null;
}

// Create and resize stay in their start column and the timed grid.
const isPinned = (gesture: Gesture) =>
  gesture.from.row === "timed" && Boolean(gesture.edge || !gesture.source);

type Gesture = {
  pointerId: number;
  point: Point;
  from: GridPointerSlot;
  source?: GridEvent;
  sourceElement?: HTMLElement;
  sourceTop?: number;
  // The source card's offset into its column and width, so a moving timed
  // card keeps the width the overlap layout gave it.
  sourceBox?: ColumnBox;
  edge?: PointerResizeEdge;
  // Mod held at pickup: change only this occurrence, with no series ask.
  thisOnly: boolean;
  moved: boolean;
  originWindow?: string;
  repositorySource: ReturnType<typeof useEventRepositorySource>;
};

type Range = NonNullable<ReturnType<typeof pointerCreateRange>>;
export type GridPointerPreview = {
  rect: NonNullable<
    ReturnType<ReturnType<typeof gridPointerGeometry>["position"]>
  >;
  title: string;
  schedule: Range;
  source?: GridEvent;
};

export type GridPointerGestureOptions = {
  rootRef: RefObject<HTMLDivElement | null>;
  eventsById: ReadonlyMap<string, GridEvent>;
  onCreateRange: (source: GridPointerSlot, range: Range) => boolean;
  resolveCalendar?: (columnKey: string) => CalendarId | null | false;
  paging?: {
    windowKey: string;
    page: (direction: 1 | -1) => void;
  };
};

function blocked() {
  if (isAppLocked()) return true;
  // Picking times makes no event, so an open draft doesn't stop it, the same
  // as a click (useGridPointerDraft).
  if (isPickingAvailability()) return false;
  return isWriteLockedAtIntent() || Boolean(useDraftStore.getState().gridDraft);
}

export function useGridPointerGestures(options: GridPointerGestureOptions) {
  const { rootRef } = options;
  const lookup = useCalendarLookup();
  const updateEvent = useUpdateEvent();
  const queryClient = useQueryClient();
  const repositorySource = useEventRepositorySource();
  const latest = useRef({ ...options, lookup, updateEvent, repositorySource });
  latest.current = { ...options, lookup, updateEvent, repositorySource };
  const [preview, setPreview] = useState<GridPointerPreview | null>(null);
  const [isHolding, setIsHolding] = useState(false);
  const cancelActive = useRef<(() => void) | null>(null);
  useAppShortcut(
    "Escape",
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      cancelActive.current?.();
    },
    { enabled: isHolding, ignoreAppLock: true },
  );
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let active: Gesture | null = null;
    let suppressClick = false;
    let frame = 0;
    let lastPoint: Point | null = null;
    let previousPreviewKey: string | null = null;
    let edgeDwell: { direction: 1 | -1; since: number } | null = null;
    let pendingWindow: string | null = null;

    const pagingPending = () => {
      if (pendingWindow !== latest.current.paging?.windowKey)
        pendingWindow = null;
      return pendingWindow !== null;
    };

    const candidate = (point: Point) => {
      if (!active || pagingPending()) return null;
      const geometry = gridPointerGeometry(root);
      const { edge, from, source } = active;
      // A timed range is confined to its start column. A resize only changes
      // the edge; drifting sideways or past the grid must not drop it.
      const pinned = isPinned(active);
      let to = geometry.slotAt(
        geometry.pinToTimed(point, pinned ? from.key : undefined),
      );
      if (!to) return null;
      if (pinned && to.row === "timed") {
        to = { ...from, minute: to.minute };
      }
      const { resolveCalendar } = latest.current;
      let calendarId: CalendarId | null | false = resolveCalendar
        ? resolveCalendar(to.key)
        : null;
      if (source && from.key === to.key) calendarId = source.calendarId ?? null;
      if (calendarId === false) return null;
      if (
        source &&
        calendarId &&
        calendarId !== source.calendarId &&
        isRecurringEvent(source)
      )
        return null;
      if (!source && from.key !== to.key && resolveCalendar) return null;
      const zone = getEffectiveTimeZone();
      const schedule = source
        ? pointerEventSchedule({
            event: source,
            from,
            to,
            edge,
            calendarId,
            zone,
          })
        : pointerCreateRange(from, to, zone);
      if (!schedule) return null;
      return {
        geometry,
        to,
        schedule,
        movedEvent: source ? (schedule as GridEvent) : null,
      };
    };

    const paint = (point: Point) => {
      const value = candidate(point);
      const rect = value?.geometry.position(
        value.schedule,
        value.to,
        getEffectiveTimeZone(),
        active?.from.row === "all-day" ? active.sourceTop : undefined,
        active?.sourceBox,
      );
      const next =
        value && rect
          ? {
              rect,
              schedule: value.schedule,
              title:
                active?.source?.title ||
                (isPickingAvailability() ? "New slot" : "New event"),
              source: active?.source,
            }
          : null;
      const key = next
        ? JSON.stringify([
            next.rect,
            next.title,
            next.schedule.startDate,
            next.schedule.endDate,
            next.schedule.isAllDay,
          ])
        : null;
      if (key === previousPreviewKey) return;
      previousPreviewKey = key;
      setPreview(next);
    };

    const animate = (now: number) => {
      frame = 0;
      if (!active?.moved || !lastPoint) return;
      const wasPaging = pendingWindow !== null;
      if (pagingPending()) {
        frame = requestAnimationFrame(animate);
        return;
      }
      if (wasPaging) paint(lastPoint);
      const geometry = gridPointerGeometry(root);
      const { paging } = latest.current;
      const direction =
        paging && active.source && !active.edge && !blocked()
          ? geometry.pageDirection(lastPoint, PAGE_ZONE)
          : null;
      if (direction !== edgeDwell?.direction)
        edgeDwell = direction ? { direction, since: now } : null;
      if (paging && edgeDwell && now - edgeDwell.since >= PAGE_DWELL_MS) {
        pendingWindow = paging.windowKey;
        const page = edgeDwell.direction;
        edgeDwell = null;
        paging.page(page);
        paint(lastPoint);
        frame = requestAnimationFrame(animate);
        return;
      }
      let didScroll = false;
      const r = geometry.timedRect;
      const pinned = isPinned(active);
      if (
        r &&
        geometry.timed &&
        (pinned || (lastPoint.x >= r.left && lastPoint.x < r.right))
      ) {
        // Keep scrolling past the edge, like other calendars. A move stops
        // at the top: the all-day row above it is a drop target.
        const up =
          pinned || lastPoint.y >= r.top
            ? r.top + SCROLL_ZONE - lastPoint.y
            : 0;
        const down = lastPoint.y - (r.bottom - SCROLL_ZONE);
        if (up > 0 || down > 0) {
          const before = geometry.timed.scrollTop;
          const speed = Math.min(up > 0 ? up : down, SCROLL_ZONE * 2) / 4;
          geometry.timed.scrollTop += Math.round(up > 0 ? -speed : speed);
          if (geometry.timed.scrollTop !== before) {
            paint(lastPoint);
            didScroll = true;
          }
        }
      }
      if (didScroll || edgeDwell) frame = requestAnimationFrame(animate);
    };

    const finish = () => {
      const previous = active;
      active = null;
      if (previous) setIsHolding(false);
      lastPoint = null;
      edgeDwell = null;
      pendingWindow = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (previousPreviewKey !== null) setPreview(null);
      previousPreviewKey = null;
      if (previous?.sourceElement)
        previous.sourceElement.removeAttribute("data-grid-pointer-source");
      root.removeAttribute("data-grid-pointer-active");
      document.documentElement.removeAttribute(GRID_POINTER_CURSOR);
    };

    const down = (e: PointerEvent) => {
      if (
        e.isPrimary === false ||
        e.button !== 0 ||
        e.pointerType === "touch" ||
        e.altKey ||
        e.shiftKey
      )
        return;
      // Mod only means something on an event: "this occurrence only".
      const thisOnly = isModKeyHeld(e);
      suppressClick = false;
      if (active || !(e.target instanceof Element) || blocked()) return;
      const point = pointOf(e);
      const geometry = gridPointerGeometry(root);
      const from = geometry.slotAt(point);
      if (!from) return;
      const el = e.target.closest<HTMLElement>(
        calendarEventIdElementSelector(),
      );
      const target = gridPointerTargetFromEvent(e);
      if (!el && (thisOnly || !target || target.kind === "card")) return;
      const sourceId = el && readCalendarEventIdFromElement(el);
      const source = sourceId
        ? latest.current.eventsById.get(sourceId)
        : undefined;
      if (
        el &&
        (!source ||
          el.hasAttribute(GRID_EVENT_READ_ONLY_ATTRIBUTE) ||
          isGridEventScheduleLocked(latest.current.lookup, source))
      )
        return;
      if (!source && latest.current.resolveCalendar?.(from.key) === false)
        return;
      const hit = e.target
        .closest(`[${GRID_POINTER_GRIP}]`)
        ?.getAttribute(GRID_POINTER_GRIP);
      let edge: PointerResizeEdge | undefined =
        hit === "start" || hit === "end" ? hit : undefined;
      if (edge && source?.isAllDay) {
        // Don't resize a clipped/continuing edge or compress an invisible
        // multi-day span in Day view. The details form still edits either date.
        const trueDate =
          edge === "start"
            ? source.startDate?.slice(0, 10)
            : source.endDate
              ? shiftPointerDate(source.endDate.slice(0, 10), -1)
              : undefined;
        if (from.date !== trueDate) edge = undefined;
      }
      active = {
        pointerId: e.pointerId,
        point,
        from,
        source,
        sourceElement: el ?? undefined,
        sourceTop: el?.getBoundingClientRect().top,
        sourceBox:
          el && from.row === "timed"
            ? geometry.boxIn(from.key, el.getBoundingClientRect())
            : undefined,
        edge,
        thisOnly,
        moved: false,
        originWindow: latest.current.paging?.windowKey,
        repositorySource: latest.current.repositorySource,
      };
      setIsHolding(true);
      lastPoint = point;
    };

    const move = (e: PointerEvent) => {
      if (!active || active.pointerId !== e.pointerId) return;
      if (!e.buttons) {
        finish();
        return;
      }
      const point = pointOf(e);
      lastPoint = point;
      if (!active.moved) {
        if (
          Math.hypot(point.x - active.point.x, point.y - active.point.y) <
          DRAG_THRESHOLD
        )
          return;
        active.moved = true;
        root.setAttribute("data-grid-pointer-active", "");
        const cursor = gesturePointerCursor(active);
        if (cursor)
          document.documentElement.setAttribute(GRID_POINTER_CURSOR, cursor);
        active.sourceElement?.setAttribute("data-grid-pointer-source", "");
        window.getSelection()?.removeAllRanges();
      }
      e.preventDefault();
      paint(point);
      if (!frame) frame = requestAnimationFrame(animate);
    };

    const up = (e: PointerEvent) => {
      if (!active || active.pointerId !== e.pointerId) return;
      const gesture = active;
      const moved =
        gesture.moved ||
        Math.hypot(e.clientX - gesture.point.x, e.clientY - gesture.point.y) >=
          DRAG_THRESHOLD;
      const value = moved ? candidate(pointOf(e)) : null;
      finish();
      if (!moved) return;
      suppressClick = true;
      if (
        blocked() ||
        !value ||
        gesture.repositorySource !== latest.current.repositorySource
      )
        return;
      if (!gesture.source) {
        latest.current.onCreateRange(gesture.from, value.schedule);
      } else if (value.movedEvent) {
        const id = gesture.source._id;
        let latestSource = id ? latest.current.eventsById.get(id) : undefined;
        // The origin event is no longer rendered after paging. Read its
        // current entity from the origin query, not the pickup snapshot.
        if (
          id &&
          !latestSource &&
          gesture.originWindow !== latest.current.paging?.windowKey
        ) {
          const cached = findEventInCache(
            queryClient,
            id,
            gesture.repositorySource,
          );
          if (cached) latestSource = eventToGridEvent(cached);
        }
        if (
          !latestSource ||
          latestSource.startDate !== gesture.source.startDate ||
          latestSource.endDate !== gesture.source.endDate ||
          latestSource.calendarId !== gesture.source.calendarId ||
          latestSource.isAllDay !== gesture.source.isAllDay ||
          isGridEventScheduleLocked(latest.current.lookup, latestSource)
        )
          return;
        const { startDate, endDate, isAllDay, calendarId } = value.movedEvent;
        // Mod at pickup or at release: this occurrence only, no series ask.
        const thisOnly = gesture.thisOnly || isModKeyHeld(e);
        if (
          startDate === latestSource.startDate &&
          endDate === latestSource.endDate &&
          isAllDay === latestSource.isAllDay &&
          calendarId === latestSource.calendarId
        )
          return;
        if (
          latest.current.updateEvent(
            {
              event: {
                ...latestSource,
                startDate,
                endDate,
                isAllDay,
                calendarId,
              },
              scopeAsk: thisOnly ? "skip" : "deferred",
            },
            true,
            {
              onOptimisticApplied: () => {
                if (id) refocusEventElement(id);
              },
            },
          )
        ) {
          recurrenceScopeOpportunityActions.settle();
          if (thisOnly && isRecurringEvent(latestSource))
            noteModMoveThisOnlyUsed();
        }
      }
    };

    const onScroll = () => {
      if (active?.moved && lastPoint) paint(lastPoint);
    };

    const cancel = (e?: PointerEvent) => {
      if (!active || (e && e.pointerId !== active.pointerId)) return;
      suppressClick = true;
      finish();
    };
    const onBlur = () => cancel();
    cancelActive.current = onBlur;
    const click = (e: MouseEvent) => {
      if (!suppressClick || !e.detail) return;
      suppressClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    root.addEventListener("pointerdown", down, true);
    root.addEventListener("click", click, true);
    root.addEventListener("scroll", onScroll, true);
    window.addEventListener("pointermove", move, {
      capture: true,
      passive: false,
    });
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("blur", onBlur);
    return () => {
      finish();
      root.removeEventListener("pointerdown", down, true);
      root.removeEventListener("click", click, true);
      root.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      cancelActive.current = null;
      window.removeEventListener("blur", onBlur);
    };
  }, [queryClient, rootRef]);
  return preview;
}
