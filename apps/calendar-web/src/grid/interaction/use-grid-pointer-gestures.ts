import { useQueryClient } from "@tanstack/react-query";
import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
import { showErrorToast } from "@web/common/utils/toast/error-toast.util";
import { useHiddenEventIds } from "@web/events/hidden/hidden-events.query";
import { useUpdateEvent } from "@web/events/mutations/useUpdateEvent";
import { findEventInCache } from "@web/events/queries/event.query.cache";
import { eventToGridEvent } from "@web/events/queries/event.view-model";
import { noteModMoveThisOnlyUsed } from "@web/events/recurrence/mod-move-this-only-hint";
import { recurrenceScopeOpportunityActions } from "@web/events/recurrence/recurrence-scope-opportunity.store";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { draftActions, useDraftStore } from "@web/events/stores/draft.store";
import { isUntouchedGridDraft } from "@web/events/stores/untouched-draft";
import {
  type ColumnBox,
  GRID_POINTER_CURSOR,
  GRID_POINTER_GRIP,
  gridPointerGeometry,
  type Point,
} from "@web/grid/interaction/grid-pointer-geometry";
import { sameGridSchedule } from "@web/grid/interaction/grid-schedule-match";
import {
  type GridPointerSlot,
  type PointerResizeEdge,
  pointerCreateRange,
  pointerEventSchedule,
  shiftPointerDate,
} from "@web/grid/interaction/pointer-schedule";
import {
  calendarEventIdElementSelector,
  calendarEventIdValueSelector,
  GRID_EVENT_READ_ONLY_ATTRIBUTE,
  readCalendarEventIdFromElement,
} from "@web/grid/interaction/view-event-registry";
import { isAppLocked } from "@web/shortcuts/app-lock";
import { isModKeyHeld } from "@web/shortcuts/keyboard-modifiers.util";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { getActiveTimedDraftDeckLayout } from "@web/views/Week/components/Draft/grid/activeTimedDraftDeckLayout";
import { gridPointerTargetFromEvent } from "@web/views/Week/pointer-intent/grid-pointer-target";

const DRAG_THRESHOLD = 6;
const SCROLL_ZONE = 38;
const PAGE_ZONE = 24;
const PAGE_DWELL_MS = 550;
// Backstop for a drop whose saved card never shows up in this grid.
const LANDING_TIMEOUT_MS = 1500;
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

// A dropped event waiting for its saved card to render at the drop spot.
// Until then the preview stays put and the source stays faded, so the card
// never flashes back to where it was picked up.
type Landing = {
  id: string;
  schedule: Pick<
    GridEvent,
    "startDate" | "endDate" | "isAllDay" | "calendarId"
  >;
  sourceElement?: HTMLElement;
  timer: number;
};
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
  const { gridDraft } = useDraftStore.getState();
  // An open draft with nothing to lose (an event opened just to look, a new
  // draft with nothing typed) gives way to the drag: it closes once the drag
  // starts. One with edits keeps the grid still so they aren't lost.
  return (
    isWriteLockedAtIntent() ||
    Boolean(gridDraft && !isUntouchedGridDraft(gridDraft))
  );
}

export function useGridPointerGestures(options: GridPointerGestureOptions) {
  const { rootRef } = options;
  const lookup = useCalendarLookup();
  const updateEvent = useUpdateEvent();
  const queryClient = useQueryClient();
  const repositorySource = useEventRepositorySource();
  const hiddenEventIds = useHiddenEventIds();
  const latest = useRef({
    ...options,
    lookup,
    updateEvent,
    repositorySource,
    hiddenEventIds,
  });
  latest.current = {
    ...options,
    lookup,
    updateEvent,
    repositorySource,
    hiddenEventIds,
  };
  const [preview, setPreview] = useState<GridPointerPreview | null>(null);
  const [isHolding, setIsHolding] = useState(false);
  const cancelActive = useRef<(() => void) | null>(null);
  const landing = useRef<Landing | null>(null);
  const endLanding = useRef<() => void>(() => {});
  // Runs in the same commit that renders the saved card, before paint: the
  // preview and the card swap without a frame of either missing or doubled.
  useLayoutEffect(() => {
    const pending = landing.current;
    if (!pending) return;
    const event = options.eventsById.get(pending.id);
    if (!event || sameGridSchedule(event, pending.schedule))
      endLanding.current();
  }, [options.eventsById]);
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
    let lastValue: ReturnType<typeof candidate> = null;
    let deck: {
      key: string;
      events: unknown;
      hidden: unknown;
      layout: ReturnType<typeof getActiveTimedDraftDeckLayout>;
    } | null = null;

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

    // A moved or resized card takes the width the overlap layout would give
    // it where it's hovering: full width over a free stretch of a day,
    // narrower beside the events it would overlap there.
    const timedBox = (value: NonNullable<ReturnType<typeof candidate>>) => {
      const moved = value.movedEvent;
      if (!moved?._id || moved.isAllDay || value.to.row !== "timed")
        return active?.sourceBox;
      const { eventsById, hiddenEventIds, resolveCalendar } = latest.current;
      // Laying out a day is the expensive part of a drag, and most mouse
      // moves stay in the same slot: reuse the answer until the slot changes.
      const key = [
        value.to.key,
        moved._id,
        moved.startDate,
        moved.endDate,
      ].join();
      if (
        deck?.key === key &&
        deck.events === eventsById &&
        deck.hidden === hiddenEventIds
      )
        return value.geometry.deckBox(value.to.key, deck.layout);
      const events = [moved];
      for (const event of eventsById.values()) {
        if (event._id === moved._id || event.isAllDay) continue;
        // Day view lays each calendar's column out on its own.
        if (resolveCalendar && event.calendarId !== moved.calendarId) continue;
        events.push(event);
      }
      const layout = getActiveTimedDraftDeckLayout(
        moved,
        events,
        hiddenEventIds,
      );
      deck = { key, events: eventsById, hidden: hiddenEventIds, layout };
      return value.geometry.deckBox(value.to.key, layout);
    };

    const paint = (point: Point, value = candidate(point)) => {
      lastValue = value;
      const rect = value?.geometry.position(
        value.schedule,
        value.to,
        getEffectiveTimeZone(),
        active?.from.row === "all-day" ? active.sourceTop : undefined,
        value ? timedBox(value) : undefined,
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

    const clearPreview = (sourceElement?: HTMLElement) => {
      if (previousPreviewKey !== null) setPreview(null);
      previousPreviewKey = null;
      sourceElement?.removeAttribute("data-grid-pointer-source");
    };

    const stopLanding = () => {
      const pending = landing.current;
      if (!pending) return;
      landing.current = null;
      window.clearTimeout(pending.timer);
      clearPreview(pending.sourceElement);
    };
    endLanding.current = stopLanding;

    // `land` keeps the preview and the faded source on screen after release
    // until the saved card renders (see the layout effect above).
    const finish = (land?: Omit<Landing, "timer" | "sourceElement">) => {
      const previous = active;
      active = null;
      if (previous) setIsHolding(false);
      lastPoint = null;
      lastValue = null;
      edgeDwell = null;
      pendingWindow = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      stopLanding();
      if (land && previousPreviewKey !== null) {
        landing.current = {
          ...land,
          sourceElement: previous?.sourceElement,
          timer: window.setTimeout(stopLanding, LANDING_TIMEOUT_MS),
        };
      } else {
        clearPreview(previous?.sourceElement);
      }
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
      stopLanding();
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
        // The form commits a typed field on blur, which lands after the
        // press: check again for edits before the drag closes the draft.
        if (blocked()) {
          suppressClick = false;
          finish();
          return;
        }
        active.moved = true;
        root.setAttribute("data-grid-pointer-active", "");
        const cursor = gesturePointerCursor(active);
        if (cursor)
          document.documentElement.setAttribute(GRID_POINTER_CURSOR, cursor);
        active.sourceElement?.setAttribute("data-grid-pointer-source", "");
        window.getSelection()?.removeAllRanges();
        if (!isPickingAvailability() && useDraftStore.getState().gridDraft) {
          draftActions.discard();
          // Closing an opened event swaps its draft card for the saved one;
          // fade that one instead, before the next paint.
          const gesture = active;
          const id = gesture.source?._id;
          if (id)
            requestAnimationFrame(() => {
              if (active !== gesture) return;
              const el = root.querySelector<HTMLElement>(
                calendarEventIdValueSelector(id),
              );
              if (!el || el === gesture.sourceElement) return;
              gesture.sourceElement = el;
              el.setAttribute("data-grid-pointer-source", "");
            });
        }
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
      // Commit what the preview shows. A release a pixel past a column edge
      // used to find no slot and silently drop the move.
      const value = moved
        ? (candidate(pointOf(e)) ?? (gesture.moved ? lastValue : null))
        : null;
      if (!moved) {
        finish();
        return;
      }
      suppressClick = true;
      if (
        blocked() ||
        !value ||
        gesture.repositorySource !== latest.current.repositorySource
      ) {
        finish();
        return;
      }
      if (!gesture.source) {
        finish();
        latest.current.onCreateRange(gesture.from, value.schedule);
        return;
      }
      const id = gesture.source._id;
      if (!value.movedEvent || !id) {
        finish();
        return;
      }
      let latestSource = latest.current.eventsById.get(id);
      // The origin event is no longer rendered after paging. Read its
      // current entity from the origin query, not the pickup snapshot.
      if (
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
        isGridEventScheduleLocked(latest.current.lookup, latestSource)
      ) {
        finish();
        return;
      }
      // A refetch mid-drag can rewrite the same times in the event's own
      // zone; only a real change elsewhere stops the drop, and never silently.
      if (!sameGridSchedule(latestSource, gesture.source)) {
        finish();
        showErrorToast("This event changed while you were moving it.");
        return;
      }
      const { startDate, endDate, isAllDay, calendarId } = value.movedEvent;
      const target = { startDate, endDate, isAllDay, calendarId };
      // Mod at pickup or at release: this occurrence only, no series ask.
      const thisOnly = gesture.thisOnly || isModKeyHeld(e);
      if (sameGridSchedule(target, latestSource)) {
        finish();
        return;
      }
      // Paint the exact drop spot so the held preview matches the save.
      paint(pointOf(e), value);
      finish({ id, schedule: target });
      const started = latest.current.updateEvent(
        {
          event: { ...latestSource, ...target },
          scopeAsk: thisOnly ? "skip" : "deferred",
        },
        true,
        {
          onOptimisticApplied: () => refocusEventElement(id),
          onOptimisticRollback: stopLanding,
        },
      );
      if (!started) {
        stopLanding();
        return;
      }
      recurrenceScopeOpportunityActions.settle();
      if (thisOnly && isRecurringEvent(latestSource)) noteModMoveThisOnlyUsed();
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
