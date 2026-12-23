import { type RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { KEYMAP } from "@core/shortcuts/keymap";
import { type Event } from "@core/types/event.contracts";
import dayjs, { type Dayjs } from "@core/util/date/dayjs";
import { isRecurringEvent } from "@core/util/event/event.util";
import { useCalendarsQuery } from "@web/calendars/calendar.query";
import {
  isGridEventInteractionReadOnly,
  isGridEventScheduleLocked,
  useCalendarLookup,
} from "@web/calendars/useCalendarLookup";
import { useDefaultTargetCalendar } from "@web/calendars/useDefaultTargetCalendar";
import {
  ID_GRID_MAIN,
  ID_SIDEBAR,
  ID_WEEK_GRID_SCROLLER,
} from "@web/common/constants/web.constants";
import { type GridEvent } from "@web/common/types/web.event.types";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";
import { getVisibleGridStartMinute } from "@web/common/utils/draft/draft.util";
import { repositionDraftByArrow } from "@web/common/utils/draft/reposition-draft-by-keyboard.util";
import {
  getCalendarEventIdFromElement,
  refocusEventElement,
} from "@web/common/utils/event/event.util";
import {
  convertAllDayToTimedDates,
  type EventEdge,
  type EventNudgeStep,
  getArrowKeyMovement,
  nudgeStepFromKeyboard,
} from "@web/common/utils/event/event-nudge.util";
import {
  nudgeEventEdgeFromKeyboard,
  nudgeEventFromKeyboard,
} from "@web/common/utils/event/event-nudge-shortcut.util";
import {
  isEditableKeyboardTarget,
  isEventFormKeyboardTarget,
} from "@web/common/utils/form/form.util";
import { formatEventClipboardText } from "@web/events/event-clipboard-text.util";
import { type GridEventDraft } from "@web/events/event-draft.types";
import {
  duplicateGridEventDraft,
  getGridDraftId,
  gridEventDraftToGridEvent,
  replaceGridDraftSchedule,
} from "@web/events/grid-event-draft.adapter";
import {
  commitDuplicateDraft,
  commitDuplicateEvent,
} from "@web/events/mutations/duplicate-event";
import {
  eventOnTargetDay,
  eventStartDay,
} from "@web/events/mutations/event-on-target-day";
import {
  type EventMutationDependencies,
  useEventMutations,
} from "@web/events/mutations/useEventMutations";
import { useUpdateEvent } from "@web/events/mutations/useUpdateEvent";
import { duplicateDraftForPastePlacement } from "@web/events/paste-preview/paste-placement.util";
import { findEventInCache } from "@web/events/queries/event.query.cache";
import { noteModMoveThisOnlyUsed } from "@web/events/recurrence/mod-move-this-only-hint";
import {
  draftActions,
  isEventFormOpen,
  useDraftStore,
} from "@web/events/stores/draft.store";
import {
  eventClipboardActions,
  useEventClipboardStore,
} from "@web/events/stores/event-clipboard.store";
import {
  eventPastePreviewActions,
  useEventPastePreviewStore,
} from "@web/events/stores/event-paste-preview.store";
import {
  edgeFocusActions,
  useEdgeFocusStore,
} from "@web/grid/shortcuts/edge-focus.store";
import {
  type FocusableGridEventTarget,
  findCalendarEventForTarget,
  type GridEventShortcutTarget,
  getChronologicallyAdjacentTarget,
  getHorizontallyAdjacentTarget,
  getNearestTargetToNow,
  getSpatiallyAdjacentTarget,
} from "@web/grid/shortcuts/focus-adjacent-grid-event";
import { isHigherEscapeOwner } from "@web/shortcuts/escape-ownership";
import { isModKeyHeld } from "@web/shortcuts/keyboard-modifiers.util";
import { eventJumpActions } from "@web/shortcuts/shift-hint/event-jump.store";
import { type ShortcutRegistryId } from "@web/shortcuts/shortcuts.registry";
import { swallowNextKeyup } from "@web/shortcuts/swallow-next-keyup";
import { recordHandledShortcutInvocation } from "@web/shortcuts/tips/shortcut-telemetry";
import { shortcutHintProgressActions } from "@web/shortcuts/tips/shortcut-tips.progress.store";
import {
  useAppShortcut,
  WRITE_EDIT_SHORTCUT,
} from "@web/shortcuts/useAppShortcut";
import { inEffectiveTimeZone } from "@web/timezone/in-time-zone";
import { deleteEventAndDiscardDraft } from "@web/views/Forms/hooks/useDeleteEvent";

// Fallback when the grid can't be measured, matching EventForm's all-day->timed toggle.
const DEFAULT_TIMED_START_MINUTE = 9 * 60;

const DRAFT_MOVEMENT_HOTKEY_OPTIONS = {
  ignoreInputs: false,
  preventDefault: false,
  stopPropagation: false,
} as const;

const SPATIAL_DIRECTION = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
} as const;

const isArrowKey = (key: string): key is keyof typeof SPATIAL_DIRECTION =>
  key in SPATIAL_DIRECTION;

// The twelve arrow registrations below differ only in hotkey and legend id:
// one handler serves all four directions, and the option bundle is fixed per
// family. These two presets keep each registration a single line, so adding a
// direction (or remapping one in KEYMAP) is a one-line edit rather than a
// five-line block that can drift from its siblings.
function useFocusMoveShortcut(
  hotkey: RegisterableHotkey,
  shortcutId: ShortcutRegistryId,
  handler: (keyboardEvent: KeyboardEvent) => void,
) {
  useAppShortcut(hotkey, handler, {
    ...DRAFT_MOVEMENT_HOTKEY_OPTIONS,
    shortcutId,
  });
}

function useMoveEventShortcut(
  hotkey: RegisterableHotkey,
  shortcutId: ShortcutRegistryId,
  handler: (keyboardEvent: KeyboardEvent) => void,
) {
  useAppShortcut(hotkey, handler, {
    ...WRITE_EDIT_SHORTCUT,
    // Alt chords are the hour/week jump, taught by their own tip.
    telemetryHintId: String(hotkey).includes("Alt") ? "nudge-hour" : "nudge",
    shortcutId,
  });
}

const isFocusInSidebarRegion = () =>
  Boolean(document.activeElement?.closest(`#${ID_SIDEBAR}`));

const claimShortcut = (keyboardEvent: KeyboardEvent) => {
  keyboardEvent.preventDefault();
  keyboardEvent.stopPropagation();
};

/**
 * First visit / returning from another tab / calendar canvas: nothing
 * particular is focused. The timed grid and week scroller are WCAG
 * scrollable regions (`tabIndex=0`), not interactive controls — treating
 * them as unspecified is what lets Arrow keys enter the event list after
 * a click on the calendar.
 */
const isUnspecifiedDocumentFocus = () => {
  const active = document.activeElement;
  if (
    active == null ||
    active === document.body ||
    active === document.documentElement
  ) {
    return true;
  }
  if (!(active instanceof HTMLElement)) return false;
  return active.id === ID_GRID_MAIN || active.id === ID_WEEK_GRID_SCROLLER;
};

// Week view: refuse moves that would leave the visible week window.
const isOutsideVisibleWeek = (
  date: Dayjs,
  days: number,
  weekDays: Dayjs[],
): boolean => {
  if (days === 0 || weekDays.length === 0) return false;
  const next = date.add(days, "day");
  const first = weekDays[0];
  const last = weekDays[weekDays.length - 1];
  if (!first || !last) return false;
  return next.isBefore(first, "day") || next.isAfter(last, "day");
};

/**
 * Form-closed grid draft whose card currently has DOM focus. Drafts stamp
 * interaction ids but are not registered as saved drag/resize targets, so
 * `targeting.getFocused()` cannot see them.
 */
const getFocusedFormClosedDraft = (): GridEvent | null => {
  if (isEventFormOpen()) return null;

  const { gridDraft } = useDraftStore.getState();
  if (!gridDraft) return null;

  const draftId = getGridDraftId(gridDraft);
  if (!draftId) return null;

  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return null;
  if (getCalendarEventIdFromElement(active) !== draftId) return null;

  return gridEventDraftToGridEvent(gridDraft);
};

const applyNudgedDatesToDraft = (
  draft: GridEventDraft,
  nudgedEvent: GridEvent,
) => {
  const start = dayjs(nudgedEvent.startDate).toDate();
  const end = dayjs(nudgedEvent.endDate).toDate();
  const schedule =
    draft.values.schedule.kind === "allDay"
      ? { kind: "allDay" as const, start, end }
      : { ...draft.values.schedule, start, end };
  return replaceGridDraftSchedule(draft, schedule);
};

export type GridEventEditDayBoundary =
  | {
      kind: "follow";
      /** Day view: navigate so a day-crossing nudge stays on screen. */
      onCrossed: (date: Dayjs) => void;
    }
  | {
      kind: "clamp";
      /** Week view: nudges that leave the visible week window shift it. */
      weekDays: Dayjs[];
      /**
       * Carry a whole-event nudge across the window edge by shifting the
       * view (days is the nudge direction; eventId is the carried event, for
       * restoring focus after the shifted window renders). Absent: refuse
       * the nudge (edge nudges always refuse - resizing across the window is
       * not a flow).
       */
      onCrossed?: (days: number, eventId: string) => void;
    };

/**
 * Shared Delete / Mod+D / Mod+C+V copy-paste / Shift+arrow nudge / draft Arrow
 * reposition / focus traversal shortcuts for Day and Week. Targeting,
 * day-boundary policy, and draft reposition stay view-specific (Day follows
 * across midnight; Week clamps to weekDays).
 *
 * Handlers close over latest render values; TanStack Hotkeys syncs the
 * callback each render, so event-list refs are unnecessary.
 */
export function useGridEventEditShortcuts({
  allDayEvents = [],
  calendarSurface,
  dayBoundary,
  dependencies = {},
  getPasteTargetDay,
  placeTimedDraft,
  repositionDraftByKey,
  targeting,
  timedEvents,
}: {
  allDayEvents?: GridEvent[];
  calendarSurface?: {
    ownsSidebarFocus(): boolean;
    ownsCursorArrows: boolean;
    onNudgeApplied(event: GridEvent): void;
    onNudgeRolledBack?(original: GridEvent, moved: GridEvent): void;
  };
  dayBoundary: GridEventEditDayBoundary;
  dependencies?: EventMutationDependencies;
  /**
   * Day a Mod+V copy lands on. Week: selected column, else focused event
   * day, else the copied event's day. Day: the column in view.
   */
  getPasteTargetDay?: (sourceDay: Dayjs) => Dayjs;
  /**
   * Shift+Arrow place-create when nothing is focused and no draft can move.
   * Seeds a timed draft at the same default as `c`, form closed.
   */
  placeTimedDraft?: () => void;
  /**
   * View-owned draft move. Return true when the draft moved so the shared
   * hook can preventDefault. Day may also navigate here on day-cross.
   */
  repositionDraftByKey: (key: string, step?: EventNudgeStep) => boolean;
  targeting: {
    focus: (target: FocusableGridEventTarget) => void;
    /** Registry-backed: the gate for any action that mutates the event. */
    getFocused: () => GridEventShortcutTarget | null;
    /** Also sees read-only cards - navigation only, never edits. */
    getFocusedNavigable: () => FocusableGridEventTarget | null;
    /** Also lists read-only cards - navigation only, never edits. */
    listNavigable: () => FocusableGridEventTarget[];
  };
  timedEvents: GridEvent[];
}) {
  const isFocusInSidebar = () =>
    isFocusInSidebarRegion() && !calendarSurface?.ownsSidebarFocus();
  const isGridEditShortcutBlocked = (event: KeyboardEvent) =>
    isEventFormOpen() || isEventFormKeyboardTarget(event) || isFocusInSidebar();
  const calendarLookup = useCalendarLookup();
  const { data: calendars } = useCalendarsQuery();
  const defaultCalendar = useDefaultTargetCalendar(calendars ?? []);
  const queryClient = useQueryClient();
  const { create: createEvent, delete: deleteEvent } =
    useEventMutations(dependencies);
  const updateEvent = useUpdateEvent(dependencies);
  const viewDayKey = (
    dayBoundary.kind === "clamp"
      ? dayBoundary.weekDays[0]
      : getPasteTargetDay?.(dayjs())
  )?.format("YYYY-MM-DD");

  // A new view or grid draft ends placement. The copied event remains available.
  // biome-ignore lint/correctness/useExhaustiveDependencies: placement ends when the visible period changes
  useEffect(() => () => eventPastePreviewActions.deactivate(), [viewDayKey]);
  useEffect(
    () =>
      useDraftStore.subscribe((state) => {
        if (state.gridDraft) eventPastePreviewActions.deactivate();
      }),
    [],
  );

  // Focused only (no hover/first-visible fallback): edit actions must
  // demand an explicit target.
  const getFocusedMutableCalendarEvent = (target = targeting.getFocused()) => {
    if (!target) return null;

    const event = findCalendarEventForTarget(target, {
      allDayEvents,
      timedEvents,
    });
    if (!event) return null;

    if (isGridEventInteractionReadOnly(calendarLookup, event)) {
      return null;
    }

    return event;
  };

  const deleteFocusedCalendarEvent = (keyboardEvent: KeyboardEvent) => {
    if (
      isEditableKeyboardTarget(keyboardEvent) ||
      isEventFormKeyboardTarget(keyboardEvent)
    ) {
      return;
    }

    if (isFocusInSidebar()) return;

    // Hidden strips stay out of the registry (no drag/resize) but can still
    // be deleted, so resolve through the navigable target. The read-only
    // check in getFocusedMutableCalendarEvent remains the delete gate.
    const event = getFocusedMutableCalendarEvent(
      targeting.getFocusedNavigable(),
    );
    if (!event) return;

    claimShortcut(keyboardEvent);
    deleteEventAndDiscardDraft(
      deleteEvent,
      event,
      isModKeyHeld(keyboardEvent) ? "skip" : undefined,
    );
  };

  const duplicateSourceEvent = (sourceEvent: Event, targetDay?: Dayjs) => {
    const source = targetDay
      ? eventOnTargetDay(sourceEvent, targetDay)
      : sourceEvent;
    const committed = commitDuplicateEvent({
      source,
      calendars: calendars ?? [],
      defaultCalendarId: defaultCalendar?.id,
      create: createEvent,
    });
    if (committed) return true;

    // No writable calendar could be resolved for the copy - fall back to
    // the create-draft form so the user can pick one.
    const duplicate = duplicateGridEventDraft(source, calendars ?? []);
    if (!duplicate) return false;

    draftActions.startGridDraft({ activity: "gridClick", draft: duplicate });
    return false;
  };

  const duplicateFocusedCalendarEvent = (keyboardEvent: KeyboardEvent) => {
    if (isGridEditShortcutBlocked(keyboardEvent)) return;

    const gridEvent = getFocusedMutableCalendarEvent();
    if (!gridEvent?._id) return;

    const sourceEvent = findEventInCache(queryClient, gridEvent._id);
    if (!sourceEvent) return;

    claimShortcut(keyboardEvent);
    duplicateSourceEvent(sourceEvent);
  };

  const copyFocusedCalendarEvent = (keyboardEvent: KeyboardEvent) => {
    // Always swallow: macOS replays a meta-released C keyup that would
    // otherwise match the create-event shortcut.
    swallowNextKeyup("c");
    if (isGridEditShortcutBlocked(keyboardEvent)) return;

    const eventId = targeting.getFocusedNavigable()?.eventId;
    if (!eventId) return;

    const sourceEvent = findEventInCache(queryClient, eventId);
    if (!sourceEvent) return;

    claimShortcut(keyboardEvent);
    eventClipboardActions.copy(sourceEvent);
    void copyText(formatEventClipboardText(sourceEvent));
    if (useDraftStore.getState().gridDraft) return;

    edgeFocusActions.reset();
    eventJumpActions.reset();
    const placement = duplicateDraftForPastePlacement(
      sourceEvent,
      calendars ?? [],
    );
    eventPastePreviewActions.setPlacement(placement);
  };

  const movePastePlacement = (keyboardEvent: KeyboardEvent) => {
    const { placement } = useEventPastePreviewStore.getState();
    if (!placement || isGridEditShortcutBlocked(keyboardEvent)) return false;
    if (!isUnspecifiedDocumentFocus() && !targeting.getFocusedNavigable()) {
      return false;
    }

    claimShortcut(keyboardEvent);
    const next = repositionDraftByArrow({
      draft: placement,
      key: keyboardEvent.key,
      step: nudgeStepFromKeyboard(keyboardEvent),
      isStartAllowed:
        dayBoundary.kind === "clamp"
          ? (start) =>
              dayBoundary.weekDays.some((day) =>
                day.isSame(inEffectiveTimeZone(start), "day"),
              )
          : undefined,
    });
    if (next) eventPastePreviewActions.setPlacement(next);
    return true;
  };

  const pasteCopiedCalendarEvent = (keyboardEvent: KeyboardEvent) => {
    // Always swallow: macOS replays a meta-released V keyup that would
    // otherwise match Join Up Next.
    swallowNextKeyup("v");
    if (isGridEditShortcutBlocked(keyboardEvent)) return;

    const sourceEvent = useEventClipboardStore.getState().event;
    if (!sourceEvent || keyboardEvent.repeat) return;

    claimShortcut(keyboardEvent);

    const { placement } = useEventPastePreviewStore.getState();
    const sourceDay = eventStartDay(sourceEvent);
    const targetDay = getPasteTargetDay?.(sourceDay) ?? sourceDay;
    eventPastePreviewActions.deactivate();

    if (placement) {
      if (
        !commitDuplicateDraft({
          draft: placement,
          defaultCalendarId: defaultCalendar?.id,
          create: createEvent,
        })
      ) {
        draftActions.startGridDraft({
          activity: "gridClick",
          draft: placement,
        });
      } else if (dayBoundary.kind === "follow") {
        const placedDay = inEffectiveTimeZone(placement.values.schedule.start);
        if (!placedDay.isSame(targetDay, "day"))
          dayBoundary.onCrossed(placedDay);
      }
      return;
    }

    if (duplicateSourceEvent(sourceEvent, targetDay)) {
      eventJumpActions.setActive(false);
    }
  };

  const describeEdgeDate = (event: GridEvent, edge: EventEdge) => {
    const date = edge === "startDate" ? event.startDate : event.endDate;
    if (!date) return "";
    const label = event.isAllDay
      ? dayjs(date).format("MMM D")
      : dayjs(date).format("h:mm A");
    const edgeName = edge === "startDate" ? "Start" : "End";
    return `${edgeName} ${label}`;
  };

  const wouldAllDayEdgeLeaveVisibleWeek = (
    event: GridEvent,
    edge: EventEdge,
    movement: { days: number },
  ) => {
    if (dayBoundary.kind !== "clamp" || !event.isAllDay) return false;

    // All-day endDate is stored exclusive (the day after the last occupied
    // day), so it's shifted back a day to compare against the inclusive
    // weekDays window — matching nudgeAllDayEdgeDates's own inclusiveEnd.
    const edgeDate =
      edge === "startDate"
        ? dayjs(event.startDate)
        : dayjs(event.endDate).subtract(1, "day");
    return isOutsideVisibleWeek(edgeDate, movement.days, dayBoundary.weekDays);
  };

  // Day view: navigate so a day-crossing move keeps the event on screen.
  const followAcrossMidnight = (
    previousStart: Dayjs,
    nudgedEvent: GridEvent,
  ) => {
    if (dayBoundary.kind !== "follow") return;
    const nextStart = dayjs(nudgedEvent.startDate).startOf("day");
    if (!nextStart.isSame(previousStart, "day")) {
      dayBoundary.onCrossed(nextStart);
    }
  };

  // Nudge one edge of a focused card. `commit` is the only difference between
  // a saved event (persist the update) and a form-closed draft (rewrite the
  // draft schedule and, on Day, follow across midnight).
  const moveFocusedEdge = (
    keyboardEvent: KeyboardEvent,
    event: GridEvent,
    edge: EventEdge,
    commit: (nudgedEvent: GridEvent) => void,
    afterNudge?: (nudgedEvent: GridEvent) => void,
  ) => {
    if (!event._id) return;

    const movement = getArrowKeyMovement(
      keyboardEvent.key,
      Boolean(event.isAllDay),
      nudgeStepFromKeyboard(keyboardEvent),
    );
    if (!movement) return;
    if (wouldAllDayEdgeLeaveVisibleWeek(event, edge, movement)) return;

    nudgeEventEdgeFromKeyboard({
      edge,
      event,
      keyboardEvent,
      onNudge: (nudgedEvent, nextEdge) => {
        shortcutHintProgressActions.demonstrate("edge-focus");
        recordHandledShortcutInvocation("edit-move-edge");
        commit(nudgedEvent);
        edgeFocusActions.setEdge(
          event._id!,
          nextEdge,
          describeEdgeDate(nudgedEvent, nextEdge),
          Boolean(nudgedEvent.isAllDay),
        );
        afterNudge?.(nudgedEvent);
      },
    });
  };

  // Holding Mod says "this occurrence only": skip the "Apply to series?" ask.
  const commitNudge = (
    keyboardEvent: KeyboardEvent,
    nudgedEvent: GridEvent,
    original?: GridEvent,
  ) => {
    const scopeAsk = isModKeyHeld(keyboardEvent) ? "skip" : "deferred";
    if (scopeAsk === "skip" && isRecurringEvent(nudgedEvent))
      noteModMoveThisOnlyUsed();
    let started = true;
    started = updateEvent({ event: nudgedEvent, scopeAsk }, true, {
      onOptimisticApplied: () => {
        draftActions.discard();
        if (calendarSurface) {
          // Some rejected writes close an existing preview synchronously.
          // Wait for updateEvent's result before moving the cursor.
          queueMicrotask(() => {
            if (started) calendarSurface.onNudgeApplied(nudgedEvent);
          });
        }
      },
      onOptimisticRollback:
        original && calendarSurface
          ? () => calendarSurface.onNudgeRolledBack?.(original, nudgedEvent)
          : undefined,
    });
  };

  const moveFocusedEventEdge = (
    keyboardEvent: KeyboardEvent,
    event: GridEvent,
    edge: EventEdge,
  ) =>
    moveFocusedEdge(keyboardEvent, event, edge, (nudgedEvent) =>
      commitNudge(keyboardEvent, nudgedEvent),
    );

  const moveFocusedDraftEdge = (
    keyboardEvent: KeyboardEvent,
    event: GridEvent,
    edge: EventEdge,
  ) => {
    const { gridDraft } = useDraftStore.getState();
    if (!gridDraft) return;

    const previousStart = dayjs(event.startDate).startOf("day");
    moveFocusedEdge(
      keyboardEvent,
      event,
      edge,
      (nudgedEvent) =>
        draftActions.setGridDraft(
          applyNudgedDatesToDraft(gridDraft, nudgedEvent),
        ),
      (nudgedEvent) => followAcrossMidnight(previousStart, nudgedEvent),
    );
  };

  const moveFocusedCalendarEvent = (keyboardEvent: KeyboardEvent) => {
    if (
      isEventFormOpen() ||
      (calendarSurface && isGridEditShortcutBlocked(keyboardEvent)) ||
      movePastePlacement(keyboardEvent)
    )
      return;

    // Narrowed once: the week window's rules (refuse, or carry by shifting the
    // view) are read three times below, and re-testing the discriminant at each
    // one only to satisfy the narrowing obscured which check is the real gate.
    const clamp = dayBoundary.kind === "clamp" ? dayBoundary : null;

    const event = getFocusedMutableCalendarEvent();
    if (event?._id) {
      if (isGridEventScheduleLocked(calendarLookup, event)) {
        return;
      }

      const edgeFocus = useEdgeFocusStore.getState();
      if (edgeFocus.eventId === event._id && edgeFocus.edge) {
        moveFocusedEventEdge(keyboardEvent, event, edgeFocus.edge);
        return;
      }

      if (
        event.isAllDay &&
        keyboardEvent.key === "ArrowDown" &&
        !keyboardEvent.altKey
      ) {
        keyboardEvent.preventDefault();
        const startMinute =
          getVisibleGridStartMinute() ?? DEFAULT_TIMED_START_MINUTE;
        const dates = convertAllDayToTimedDates(event, startMinute);
        shortcutHintProgressActions.demonstrate("all-day-to-grid");
        if (calendarSurface) return;
        commitNudge(keyboardEvent, { ...event, ...dates, isAllDay: false });
        refocusEventElement(event._id);
        return;
      }

      const movement = getArrowKeyMovement(
        keyboardEvent.key,
        Boolean(event.isAllDay),
        nudgeStepFromKeyboard(keyboardEvent),
      );
      if (!movement) return;

      const crossesWeekWindow = Boolean(
        clamp &&
          isOutsideVisibleWeek(
            dayjs(event.startDate),
            movement.days,
            clamp.weekDays,
          ),
      );
      // Without a carry handler the window edge is a wall (old behavior).
      if (crossesWeekWindow && !clamp?.onCrossed) return;

      const previousStart = dayjs(event.startDate).startOf("day");

      nudgeEventFromKeyboard({
        event,
        keyboardEvent,
        onNudge: (nudgedEvent) => {
          shortcutHintProgressActions.demonstrate(
            keyboardEvent.altKey ? "nudge-hour" : "nudge",
          );
          commitNudge(keyboardEvent, nudgedEvent, event);
          followAcrossMidnight(previousStart, nudgedEvent);
          if (crossesWeekWindow && movement.days !== 0 && nudgedEvent._id) {
            clamp?.onCrossed?.(movement.days, nudgedEvent._id);
          }
        },
      });
      return;
    }

    // No focused mutable saved event: if a form-closed draft has an edge
    // focused, nudge that edge. Otherwise reposition the whole draft, or
    // place one when the grid is idle. Do not place over an existing draft
    // (failed clamp/midnight move) or while a read-only/draft card is focused.
    const draftEvent = getFocusedFormClosedDraft();
    if (draftEvent?._id) {
      const edgeFocus = useEdgeFocusStore.getState();
      if (edgeFocus.eventId === draftEvent._id && edgeFocus.edge) {
        moveFocusedDraftEdge(keyboardEvent, draftEvent, edgeFocus.edge);
        return;
      }
    }

    const didMoveDraft = repositionDraftByKey(
      keyboardEvent.key,
      nudgeStepFromKeyboard(keyboardEvent),
    );
    if (didMoveDraft) {
      claimShortcut(keyboardEvent);
      return;
    }

    // getFocusedNavigable, not getFocused: a focused read-only card is still a
    // focused card, and the guard's job is to not drop a new draft under one.
    if (targeting.getFocusedNavigable() || useDraftStore.getState().gridDraft) {
      return;
    }

    if (placeTimedDraft) {
      placeTimedDraft();
      recordHandledShortcutInvocation("create-place-timed");
    }
  };

  const cycleEdgeFocus = (keyboardEvent: KeyboardEvent) => {
    // Form fields, the sidebar, and an open event form keep native Tab.
    if (
      isEditableKeyboardTarget(keyboardEvent) ||
      isFocusInSidebar() ||
      isEventFormOpen()
    ) {
      return;
    }

    const event =
      getFocusedMutableCalendarEvent() ?? getFocusedFormClosedDraft();
    if (!event?._id) return;

    const forward = !keyboardEvent.shiftKey;
    const { eventId, edge } = useEdgeFocusStore.getState();
    const currentEdge = eventId === event._id ? edge : null;
    // Forward enters at the start edge and exits (natively, past the end
    // edge) rather than wrapping — an unconditional wrap would trap keyboard
    // focus on the card forever, since Tab is the only way in or out.
    const exiting = forward
      ? currentEdge === "endDate"
      : currentEdge === "startDate";
    if (exiting) {
      edgeFocusActions.reset();
      return;
    }

    claimShortcut(keyboardEvent);
    edgeFocusActions.cycle(
      event._id,
      forward ? "forward" : "backward",
      Boolean(event.isAllDay),
    );
  };

  const onEscape = (keyboardEvent: KeyboardEvent) => {
    if (isHigherEscapeOwner()) return;
    if (useEventPastePreviewStore.getState().placement) {
      claimShortcut(keyboardEvent);
      edgeFocusActions.reset();
      eventPastePreviewActions.deactivate();
      return;
    }
    if (useEdgeFocusStore.getState().eventId) {
      edgeFocusActions.reset();
      return;
    }

    const { gridDraft, status } = useDraftStore.getState();
    if (
      status?.activity === "keyboardPlace" &&
      !status.isFormOpen &&
      gridDraft
    ) {
      draftActions.discard();
    }
  };

  // `targeting` is a fresh object every render for some callers (Day/Week
  // build it inline), so the settle effect below reads it through a ref
  // instead of depending on it directly — otherwise it would tear down and
  // rebuild its listeners on every unrelated re-render, which can cancel a
  // check that was already in flight.
  const targetingRef = useRef(targeting);
  targetingRef.current = targeting;

  // Edge focus tracks a specific event's DOM element, which React replaces
  // after every committed nudge (refocusEventElement restores focus to the
  // new element within a few frames). A focusin landing on a *different*
  // event is unambiguous and resets immediately. A focusin/focusout landing
  // on nothing (the brief focus-to-body gap mid-remount) is ambiguous, so
  // that case alone waits a tick for refocusEventElement to restore focus
  // before treating it as "focus left the event".
  // Draft cards are not registered, so targeting.getFocused() is null while
  // a draft is still focused — resolve those via the draft store + DOM id.
  useEffect(() => {
    let timer = 0;
    const resolveFocusedEventId = () =>
      targetingRef.current.getFocused()?.eventId ??
      getFocusedFormClosedDraft()?._id ??
      null;
    const checkAfterDelay = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const { eventId } = useEdgeFocusStore.getState();
        if (!eventId) return;
        if (resolveFocusedEventId() !== eventId) {
          edgeFocusActions.reset();
        }
      }, 0);
    };
    const sync = () => {
      const { eventId } = useEdgeFocusStore.getState();
      if (!eventId) return;

      const focusedId = resolveFocusedEventId();
      if (!focusedId) {
        checkAfterDelay();
        return;
      }
      if (focusedId !== eventId) {
        window.clearTimeout(timer);
        edgeFocusActions.reset();
      }
    };

    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", sync);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", sync);
    };
  }, []);

  const moveDraftOrFocusAdjacent = (keyboardEvent: KeyboardEvent) => {
    if (calendarSurface?.ownsCursorArrows) return;
    if (
      isEditableKeyboardTarget(keyboardEvent) ||
      // Radio groups (RSVP, color) move their selection with arrows natively.
      (keyboardEvent.target instanceof HTMLInputElement &&
        keyboardEvent.target.type === "radio") ||
      movePastePlacement(keyboardEvent)
    )
      return;

    const didMove = repositionDraftByKey(keyboardEvent.key);
    if (didMove) {
      claimShortcut(keyboardEvent);
      recordHandledShortcutInvocation("edit-move");
      return;
    }

    if (isEventFormOpen()) return;
    if (!isArrowKey(keyboardEvent.key)) return;

    const focused = targeting.getFocusedNavigable();
    const visible = targeting.listNavigable();

    // Day view: Up/Down move chronological focus; Left/Right move to the
    // overlap column beside the focused event. Period changes stay on j/k
    // (same split as week view: arrows focus, j/k navigate). Week uses
    // spatial adjacency across the visible days. With no event focused and
    // no particular control focused, the first arrow seeds the nearest-to-now
    // event instead of no-op'ing.
    const direction = SPATIAL_DIRECTION[keyboardEvent.key];
    let adjacent: FocusableGridEventTarget | null = null;
    if (focused) {
      adjacent =
        dayBoundary.kind !== "follow"
          ? getSpatiallyAdjacentTarget({
              allDayEvents,
              direction,
              focused,
              timedEvents,
              visible,
              weekDays: dayBoundary.weekDays,
            })
          : direction === "left" || direction === "right"
            ? getHorizontallyAdjacentTarget({ direction, focused, visible })
            : getChronologicallyAdjacentTarget({
                allDayEvents,
                direction: direction === "up" ? "previous" : "next",
                focused,
                timedEvents,
                visible,
              });
    } else if (isUnspecifiedDocumentFocus()) {
      adjacent = getNearestTargetToNow({
        allDayEvents,
        timedEvents,
        visible,
      });
    }
    if (!adjacent) return;

    claimShortcut(keyboardEvent);
    adjacent.element.scrollIntoView({ block: "nearest" });
    targeting.focus(adjacent);
  };

  // The handler claims the key only when it deletes an event, so forward
  // delete keeps working in text inputs (Settings, the palette, forms).
  useAppShortcut("Delete", deleteFocusedCalendarEvent, {
    ...WRITE_EDIT_SHORTCUT,
    ignoreInputs: false,
    preventDefault: false,
    stopPropagation: false,
    shortcutId: "edit-delete",
  });
  // Mod+Delete deletes only this occurrence of a repeating event, no ask.
  useAppShortcut("Mod+Delete", deleteFocusedCalendarEvent, {
    ...WRITE_EDIT_SHORTCUT,
    ignoreInputs: false,
    preventDefault: false,
    stopPropagation: false,
    shortcutId: "edit-delete-this-only",
  });
  useAppShortcut("Mod+D", duplicateFocusedCalendarEvent, {
    ...WRITE_EDIT_SHORTCUT,
    ignoreInputs: false,
    shortcutId: "edit-duplicate",
  });
  useAppShortcut("Mod+C", copyFocusedCalendarEvent, {
    ...WRITE_EDIT_SHORTCUT,
    ignoreInputs: true,
    shortcutId: "edit-copy",
  });
  useAppShortcut("Mod+V", pasteCopiedCalendarEvent, {
    ...WRITE_EDIT_SHORTCUT,
    ignoreInputs: true,
    shortcutId: "edit-paste",
  });
  // One handler per family, one row per direction: the local aliases keep each
  // registration on a single line so the table reads as the table it is.
  const onFocusMove = moveDraftOrFocusAdjacent;
  const focusKeys = KEYMAP.moveFocus.hotkeys;
  useFocusMoveShortcut(focusKeys.up, "edit-focus-prev", onFocusMove);
  useFocusMoveShortcut(focusKeys.down, "edit-focus-next", onFocusMove);
  useFocusMoveShortcut(focusKeys.left, "edit-focus-left", onFocusMove);
  useFocusMoveShortcut(focusKeys.right, "edit-focus-right", onFocusMove);

  const onMove = moveFocusedCalendarEvent;
  const { hotkeys: fine, coarseHotkeys: coarse } = KEYMAP.moveEvent;
  useMoveEventShortcut(fine.up, "edit-move-earlier", onMove);
  useMoveEventShortcut(fine.down, "edit-move-later", onMove);
  useMoveEventShortcut(fine.left, "edit-move-prev-day", onMove);
  useMoveEventShortcut(fine.right, "edit-move-next-day", onMove);
  useMoveEventShortcut(coarse.up, "edit-move-hour-earlier", onMove);
  useMoveEventShortcut(coarse.down, "edit-move-hour-later", onMove);
  useMoveEventShortcut(coarse.left, "edit-move-week-earlier", onMove);
  useMoveEventShortcut(coarse.right, "edit-move-week-later", onMove);
  // Mod variants change only this occurrence of a repeating event.
  const { thisOnlyHotkeys: only, thisOnlyCoarseHotkeys: onlyCoarse } =
    KEYMAP.moveEvent;
  useMoveEventShortcut(only.up, "edit-move-this-only", onMove);
  useMoveEventShortcut(only.down, "edit-move-this-only", onMove);
  useMoveEventShortcut(only.left, "edit-move-this-only", onMove);
  useMoveEventShortcut(only.right, "edit-move-this-only", onMove);
  useMoveEventShortcut(onlyCoarse.up, "edit-move-this-only", onMove);
  useMoveEventShortcut(onlyCoarse.down, "edit-move-this-only", onMove);
  useMoveEventShortcut(onlyCoarse.left, "edit-move-this-only", onMove);
  useMoveEventShortcut(onlyCoarse.right, "edit-move-this-only", onMove);

  useAppShortcut(KEYMAP.edgeFocus.hotkey, cycleEdgeFocus, {
    ...DRAFT_MOVEMENT_HOTKEY_OPTIONS,
    ...WRITE_EDIT_SHORTCUT,
    shortcutId: "edit-cycle-edge",
  });
  useAppShortcut("Shift+Tab", cycleEdgeFocus, {
    ...DRAFT_MOVEMENT_HOTKEY_OPTIONS,
    shortcutId: "edit-cycle-edge",
  });
  useAppShortcut("Escape", onEscape, DRAFT_MOVEMENT_HOTKEY_OPTIONS);
}
