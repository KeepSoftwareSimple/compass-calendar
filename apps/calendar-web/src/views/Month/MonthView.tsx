import { useQueryClient } from "@tanstack/react-query";
import { useBlocker, useRouter } from "@tanstack/react-router";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import { EventIdSchema } from "@core/types/domain-primitives";
import { type Event } from "@core/types/event.contracts";
import dayjs, { type Dayjs } from "@core/util/date/dayjs";
import { isWriteLockedAtIntent } from "@web/billing/billing-write-lock";
import { promptShortcutUpgrade } from "@web/billing/prompt-shortcut-upgrade";
import { useIsTrialing } from "@web/billing/useIsTrialing";
import {
  calendarQueryKeys,
  useCalendarsQuery,
} from "@web/calendars/calendar.query";
import {
  buildCalendarLookup,
  isGridEventScheduleLocked,
  useCalendarLookup,
} from "@web/calendars/useCalendarLookup";
import { useDefaultTargetCalendar } from "@web/calendars/useDefaultTargetCalendar";
import { ROOT_ROUTES } from "@web/common/constants/routes";
import { ID_MAIN } from "@web/common/constants/web.constants";
import { useHorizontalNavigation } from "@web/common/hooks/useHorizontalNavigation";
import { useMinuteTick } from "@web/common/hooks/useMinuteTick";
import { type GridEvent } from "@web/common/types/web.event.types";
import { onViewCommand } from "@web/common/utils/dom/view-command-bus";
import {
  createTimedDraft,
  startTimedDraftAt,
  timedDraftEnd,
} from "@web/common/utils/draft/draft.util";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import { DirtyParser } from "@web/common/utils/parse/dirty.parser";
import { CalendarConnectionBannerGate } from "@web/components/CalendarConnectionBanner/CalendarConnectionBannerGate";
import { CalendarHeader } from "@web/components/CalendarHeader/CalendarHeader";
import { CommandPalette } from "@web/components/CommandPalette/CommandPalette";
import { COMMAND_PALETTE_PLACEHOLDER } from "@web/components/CommandPalette/more.cmd.constants";
import { ContextMenuWrapper } from "@web/components/ContextMenu/GridContextMenuWrapper";
import { DemoEventsBannerGate } from "@web/components/DemoEventsBanner/DemoEventsBannerGate";
import { SidebarEventDetails } from "@web/components/Sidebar/EventDetails/SidebarEventDetails";
import { ResizableSidebarPanel } from "@web/components/Sidebar/ResizableSidebarPanel";
import { Sidebar } from "@web/components/Sidebar/Sidebar";
import { useFocusSidebarShortcut } from "@web/components/Sidebar/useFocusSidebarShortcut";
import { useSidebarShortcuts } from "@web/components/Sidebar/useSidebarShortcuts";
import { welcomeGuideActions } from "@web/components/WelcomeModal/welcome.guide.store";
import { toDemoEventsRange } from "@web/events/demo-events.util";
import { type GridEventDraft } from "@web/events/event-draft.types";
import {
  allDayGridSchedule,
  createGridEventDraft,
  editGridEventDraft,
  getGridDraftId,
  gridEventDraftToGridEvent,
} from "@web/events/grid-event-draft.adapter";
import { useUpdateEvent } from "@web/events/mutations/useUpdateEvent";
import { findEventInCache } from "@web/events/queries/event.query.cache";
import { weekEventsQueryOptions } from "@web/events/queries/event.query.options";
import { useEventListCalendarIds } from "@web/events/queries/useEventListCalendarIds";
import { recurrenceScopeOpportunityActions } from "@web/events/recurrence/recurrence-scope-opportunity.store";
import {
  getEventRepositorySourceSnapshot,
  useEventRepositorySource,
} from "@web/events/repositories/event.repository.source.store";
import {
  draftActions,
  selectGridDraft,
  selectIsEventFormOpen,
  useDraftStore,
} from "@web/events/stores/draft.store";
import {
  selectIsSidebarOpen,
  useViewStore,
  viewActions,
} from "@web/events/stores/view.store";
import { nowCueActions } from "@web/grid/now-cue/now-cue.store";
import { NotificationPermissionBannerGate } from "@web/notifications/NotificationPermissionBannerGate";
import { isAppLocked } from "@web/shortcuts/app-lock";
import { isFloatingLayerOpen } from "@web/shortcuts/floating-layer";
import { getShortcutMenuSections } from "@web/shortcuts/shortcuts.registry";
import { shortcutHintProgressActions } from "@web/shortcuts/tips/shortcut-tips.progress.store";
import { useCalendarUiFocusLeftShortcut } from "@web/shortcuts/ui-focus/useUiFocusShortcuts";
import {
  useAppShortcutUp,
  WRITE_CREATE_SHORTCUT,
} from "@web/shortcuts/useAppShortcut";
import { useEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import {
  calendarDateInEffectiveTimeZone,
  inEffectiveTimeZone,
} from "@web/timezone/in-time-zone";
import { TimezoneMismatchBannerGate } from "@web/timezone/TimezoneMismatchBannerGate";
import { DiscardUnsavedChangesDialog } from "@web/views/Forms/EventForm/DiscardUnsavedChangesDialog";
import { MonthAgenda } from "@web/views/Month/MonthAgenda";
import { MonthAllDayRangeControls } from "@web/views/Month/MonthAllDayRangeControls";
import { MonthGrid } from "@web/views/Month/MonthGrid";
import { MonthPointerGestureLayer } from "@web/views/Month/MonthPointerGestureLayer";
import {
  chooseMonthRangeEdge,
  type MonthAllDayRange,
  monthAllDayBounds,
  monthRangeEdge,
  monthRangeEditStillMatches,
  shiftMonthRangeDate,
  toggleMonthRangeEdge,
} from "@web/views/Month/month-all-day-range";
import { type MonthOccurrence } from "@web/views/Month/month-occurrences";
import {
  MONTH_DATE_JUMP_HINT_PARTS,
  MONTH_MOVE_A_DAY_HINT_PARTS,
} from "@web/views/Month/month-status-hints";
import { monthQueryRange, monthWindow } from "@web/views/Month/month-window";
import { useMonthEventShortcuts } from "@web/views/Month/useMonthEventShortcuts";
import { useMonthEvents } from "@web/views/Month/useMonthEvents";
import { useMonthKeys } from "@web/views/Month/useMonthKeys";
import { useMonthNavigation } from "@web/views/Month/useMonthNavigation";
import { Dedication } from "@web/views/Week/components/Dedication/Dedication";

const DATE_FORMAT = dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT;
const EMPTY: readonly MonthOccurrence[] = [];
// Draws a draft on the grid before it has an id of its own.
const MONTH_DRAFT_ID = "month-draft";
function monthDraftEvent(draft: GridEventDraft): GridEvent {
  const event = gridEventDraftToGridEvent(draft);
  return { ...event, _id: event._id ?? MONTH_DRAFT_ID };
}
const RANGE_STEPS: Readonly<Partial<Record<string, number>>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};
type RangeSession = {
  range: MonthAllDayRange;
  origin: string;
  /** Saved event and its grid copy when adjusting dates; absent for a new event. */
  edit?: { event: Event; gridEvent: GridEvent };
  source: ReturnType<typeof getEventRepositorySourceSnapshot>;
};

export function MonthView() {
  const { dateString, window, page, select, step, cancelPendingNavigation } =
    useMonthNavigation();
  const timeZone = useEffectiveTimeZone();
  const router = useRouter();
  const now = useMinuteTick().tz(timeZone);
  const today = now.format(DATE_FORMAT);
  const selected = useMemo(
    () => calendarDateInEffectiveTimeZone(dateString, timeZone),
    [dateString, timeZone],
  );
  const start = useMemo(
    () => calendarDateInEffectiveTimeZone(window.startKey, timeZone),
    [window.startKey, timeZone],
  );
  const end = useMemo(
    () =>
      calendarDateInEffectiveTimeZone(
        window.weeks.flat().at(-1) ?? dateString,
        timeZone,
      ).endOf("day"),
    [window, timeZone, dateString],
  );
  const draft = useDraftStore(selectGridDraft);
  const [rangeSession, setRangeSessionState] = useState<RangeSession | null>(
    null,
  );
  const rangeBounds = rangeSession
    ? monthAllDayBounds(rangeSession.range)
    : null;
  // Draw the event being edited where its new dates put it, whether the
  // dates come from the form or from the date keys.
  const edited = useMemo(() => {
    if (rangeSession?.edit) {
      const { start, exclusiveEnd } = monthAllDayBounds(rangeSession.range);
      return {
        ...rangeSession.edit.gridEvent,
        startDate: start,
        endDate: exclusiveEnd,
      };
    }
    return draft ? monthDraftEvent(draft) : null;
  }, [draft, rangeSession]);
  // A new or edited event that is not saved yet, styled like Week's draft.
  const draftId = draft ? (getGridDraftId(draft) ?? MONTH_DRAFT_ID) : null;
  const {
    occurrences,
    gridOccurrences,
    isPending,
    isPlaceholderData,
    isError,
    refetch,
  } = useMonthEvents(window, timeZone, edited);
  const { data: calendars, isPending: calendarsLoading } = useCalendarsQuery();
  const calendarLookup = useCalendarLookup();
  const calendarIds = useEventListCalendarIds();
  const defaultCalendar = useDefaultTargetCalendar(calendars ?? []);
  const source = useEventRepositorySource();
  const queryClient = useQueryClient();
  const updateEvent = useUpdateEvent();
  const isTrialing = useIsTrialing();
  const isSidebarOpen = useViewStore(selectIsSidebarOpen);
  const isFormOpen = useDraftStore(selectIsEventFormOpen);
  const currentRange = useRef<RangeSession | null>(null);
  const expectedRangeDates = useRef(new Set<string>());
  const [rangeNotice, setRangeNotice] = useState("");
  const [moveNotice, setMoveNotice] = useState<{
    date: string;
    text: string;
  } | null>(null);
  const [dropAnnouncement, setDropAnnouncement] = useState("");
  const confirmingRange = useRef<RangeSession | null>(null);
  const [checkingRange, setCheckingRange] = useState(false);
  const setRangeSession = useCallback((session: RangeSession | null) => {
    currentRange.current = session;
    if (!session) {
      expectedRangeDates.current.clear();
      confirmingRange.current = null;
      setCheckingRange(false);
    } else setRangeNotice("");
    setRangeSessionState(session);
  }, []);
  useLayoutEffect(() => {
    const session = currentRange.current;
    if (!session) return;
    if (
      session.source !== source ||
      !expectedRangeDates.current.has(dateString)
    ) {
      setRangeSession(null);
    } else if (dateString === session.range.moving) {
      expectedRangeDates.current = new Set([dateString]);
    }
  }, [dateString, setRangeSession, source]);
  useLayoutEffect(
    () => () => {
      currentRange.current = null;
      confirmingRange.current = null;
    },
    [],
  );
  const [agendaDate, setAgendaDate] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const selectedCell = useRef<HTMLTableCellElement>(null);
  const agendaRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  // Capture the departure date so closing the agenda cannot consume the
  // focus request on the old cell before the new date commits.
  const focusGridFrom = useRef<string | null>("");
  const focusAgendaNext = useRef(false);
  const previousFormOpen = useRef(false);
  const pendingEdit = useRef<{ date: string; draft: GridEventDraft } | null>(
    null,
  );
  const isAgendaOpen = agendaDate === dateString;
  const agendaOccurrences = isAgendaOpen
    ? (occurrences.get(dateString) ?? EMPTY)
    : EMPTY;
  const focusedOccurrence = agendaOccurrences.find(
    (item) => item.id === focusedId,
  );
  const activeId = focusedOccurrence?.id ?? null;
  const canShowWriteHints = !calendarsLoading && !isWriteLockedAtIntent();
  const canNudgeFocused = Boolean(
    canShowWriteHints &&
      focusedOccurrence &&
      !isGridEventScheduleLocked(calendarLookup, focusedOccurrence.event),
  );

  const setSelectedCell = useCallback(
    (node: HTMLTableCellElement | null) => {
      selectedCell.current = node;
      if (
        node &&
        focusGridFrom.current !== null &&
        focusGridFrom.current !== dateString &&
        !isFormOpen &&
        !isAgendaOpen
      ) {
        focusGridFrom.current = null;
        node.focus();
      }
    },
    [dateString, isAgendaOpen, isFormOpen],
  );
  const focusGrid = useCallback(() => {
    selectedCell.current?.focus();
    if (document.activeElement !== selectedCell.current) {
      gridRef.current
        ?.querySelector<HTMLElement>('[role="gridcell"][aria-selected="true"]')
        ?.focus();
    }
  }, []);
  const occurrencesRef = useRef(occurrences);
  occurrencesRef.current = occurrences;
  const agendaDateRef = useRef(agendaDate);
  agendaDateRef.current = agendaDate;
  const focusedIdRef = useRef(focusedId);
  focusedIdRef.current = focusedId;
  const agendaTrigger = useRef<HTMLElement | null>(null);
  const closeAgenda = () => {
    const trigger = agendaTrigger.current;
    agendaTrigger.current = null;
    setMoveNotice(null);
    setAgendaDate(null);
    if (trigger?.isConnected && selectedCell.current?.contains(trigger)) {
      trigger.focus();
    } else focusGrid();
  };
  const focusOccurrence = useCallback((id: string | null) => {
    if (!agendaRef.current) return;
    const target = id
      ? agendaRef.current.querySelector<HTMLElement>(
          `[data-month-interaction-event-id="${CSS.escape(id)}"]`,
        )
      : null;
    if (target) {
      target.focus();
      return;
    }
    const first = agendaRef.current.querySelector<HTMLElement>(
      "[data-month-interaction-event-id]",
    );
    if (first) {
      first.focus();
      return;
    }
    const create = agendaRef.current.querySelector<HTMLElement>(
      "[data-month-agenda-primary-action]",
    );
    if (create) {
      create.focus();
      return;
    }
    agendaRef.current.focus();
  }, []);
  const setAgendaElement = useCallback(
    (node: HTMLElement | null) => {
      agendaRef.current = node;
      if (node && focusAgendaNext.current) {
        focusAgendaNext.current = false;
        focusOccurrence(activeId ?? agendaOccurrences[0]?.id ?? null);
      }
    },
    [activeId, agendaOccurrences, focusOccurrence],
  );
  useLayoutEffect(() => {
    if (isFormOpen) {
      previousFormOpen.current = true;
      return;
    }
    const formJustClosed = previousFormOpen.current;
    previousFormOpen.current = false;
    if (formJustClosed && isAgendaOpen && agendaOccurrences.length === 0) {
      setFocusedId(null);
      setAgendaDate(null);
      requestAnimationFrame(focusGrid);
      return;
    }
    if (
      isAgendaOpen &&
      agendaRef.current &&
      (focusAgendaNext.current || formJustClosed)
    ) {
      focusAgendaNext.current = false;
      if (focusedId && !activeId) {
        const nextId = agendaOccurrences[0]?.id ?? null;
        setFocusedId(nextId);
        focusOccurrence(nextId);
      } else {
        focusOccurrence(activeId ?? agendaOccurrences[0]?.id ?? null);
      }
    } else if (formJustClosed) {
      requestAnimationFrame(focusGrid);
    }
  }, [
    activeId,
    agendaOccurrences,
    focusedId,
    focusGrid,
    focusOccurrence,
    isAgendaOpen,
    isFormOpen,
  ]);
  const occurrenceStillExists = useCallback(
    (id: string) =>
      [...occurrences.values()].some((items) =>
        items.some((item) => item.id === id),
      ),
    [occurrences],
  );
  useLayoutEffect(() => {
    if (!isAgendaOpen || !focusedId || isFormOpen) return;
    if (agendaOccurrences.some((item) => item.id === focusedId)) return;
    if (occurrenceStillExists(focusedId)) return;
    setFocusedId(null);
    setAgendaDate(null);
    requestAnimationFrame(focusGrid);
  }, [
    agendaOccurrences,
    focusedId,
    focusGrid,
    isAgendaOpen,
    isFormOpen,
    occurrenceStillExists,
  ]);
  useEffect(() => {
    return useDraftStore.subscribe((state, prev) => {
      if (!prev.gridDraft || state.gridDraft) return;
      const day = agendaDateRef.current ?? dateString;
      const list = occurrencesRef.current.get(day) ?? [];
      const dayCleared = list.length === 0;
      const focus = focusedIdRef.current;
      const focusRemoved =
        Boolean(focus) &&
        ![...occurrencesRef.current.values()].some((items) =>
          items.some((item) => item.id === focus),
        );
      if (dayCleared || focusRemoved) {
        setFocusedId(null);
        setAgendaDate(null);
        requestAnimationFrame(focusGrid);
        return;
      }
      if (!agendaDateRef.current) {
        requestAnimationFrame(focusGrid);
      }
    });
  }, [dateString, focusGrid]);

  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (current.pathname === next.pathname) return false;
      const liveDraft = useDraftStore.getState().gridDraft;
      if (!liveDraft) return false;
      if (
        liveDraft.kind === "create" ||
        DirtyParser.isGridDraftDirty(liveDraft)
      )
        return true;
      draftActions.discard();
      return false;
    },
    withResolver: true,
    enableBeforeUnload: () => {
      const liveDraft = useDraftStore.getState().gridDraft;
      return Boolean(
        liveDraft &&
          (liveDraft.kind === "create" ||
            DirtyParser.isGridDraftDirty(liveDraft)),
      );
    },
  });
  const previousPeriod = useCallback(() => {
    setRangeSession(null);
    focusGridFrom.current = dateString;
    page(-1);
  }, [dateString, page, setRangeSession]);
  const nextPeriod = useCallback(() => {
    setRangeSession(null);
    focusGridFrom.current = dateString;
    page(1);
  }, [dateString, page, setRangeSession]);
  const goToToday = useCallback(() => {
    setRangeSession(null);
    if (dateString === today) nowCueActions.pulse();
    else {
      focusGridFrom.current = dateString;
      select(today);
    }
  }, [dateString, select, setRangeSession, today]);
  useHorizontalNavigation({
    containerRef: mainRef,
    onNext: nextPeriod,
    onPrevious: previousPeriod,
    vertical: true,
  });
  useSidebarShortcuts();
  useFocusSidebarShortcut();
  useCalendarUiFocusLeftShortcut(focusGrid);

  const openDate = (date: string, id: string | null = null) => {
    if (currentRange.current) return;
    focusAgendaNext.current = true;
    setFocusedId(id);
    setAgendaDate(date);
    select(date);
  };
  const openOccurrence = (date: string, item: MonthOccurrence) => {
    if (currentRange.current) return;
    const { gridDraft } = useDraftStore.getState();
    // An open event with no edits gives way to the next one, as in Week. One
    // with edits, or a new event, stays so nothing typed is lost.
    if (
      gridDraft &&
      (gridDraft.kind === "create" ||
        getGridDraftId(gridDraft) === item.id ||
        DirtyParser.isGridDraftDirty(gridDraft))
    )
      return;
    const event = findEventInCache(queryClient, item.id, source);
    const edit = event ? editGridEventDraft(event) : null;
    if (!edit) return;
    if (gridDraft) draftActions.discard();
    openDate(date, item.id);
    if (date !== dateString) {
      pendingEdit.current = { date, draft: edit };
      return;
    }
    draftActions.startGridDraft({ activity: "keyboardEdit", draft: edit });
  };
  useEffect(() => {
    const next = pendingEdit.current;
    if (!next || next.date !== dateString) return;
    pendingEdit.current = null;
    if (!useDraftStore.getState().gridDraft) {
      draftActions.startGridDraft({
        activity: "keyboardEdit",
        draft: next.draft,
      });
    }
  }, [dateString]);
  // Undo/redo uses the shared mutation cache. If it moved the focused
  // occurrence, follow it in the dated agenda instead of leaving focus on an
  // empty date. A visibility change from the sidebar does not steal focus.
  useEffect(() => {
    if (!isAgendaOpen || isFormOpen || !focusedId || activeId) return;
    const active = document.activeElement;
    if (active !== document.body && !agendaRef.current?.contains(active))
      return;
    // Follow only within this month. Each month reads its own cached range,
    // and while those disagree about a moved event (a sync still landing),
    // following across months bounced between two months forever.
    for (const [date, items] of occurrences) {
      if (!date.startsWith(window.monthKey)) continue;
      if (!items.some((item) => item.id === focusedId)) continue;
      focusAgendaNext.current = true;
      setAgendaDate(date);
      select(date);
      return;
    }
  }, [
    activeId,
    focusedId,
    isAgendaOpen,
    isFormOpen,
    occurrences,
    select,
    window.monthKey,
  ]);

  const changeDate = (date: string) => {
    setRangeSession(null);
    if (date === dateString) {
      select(date);
      return;
    }
    focusGridFrom.current = dateString;
    setAgendaDate(null);
    select(date);
  };
  const shiftAgendaDay = (offsetDays: number) => {
    const next = dayjs.utc(agendaDate ?? dateString).add(offsetDays, "day");
    const nextKey = next.format(DATE_FORMAT);
    focusAgendaNext.current = true;
    setFocusedId(null);
    setAgendaDate(nextKey);
    if (nextKey !== dateString) {
      focusGridFrom.current = dateString;
      select(nextKey);
    }
  };

  const activeMove = useRef<{
    event: GridEvent;
    origin: string;
    destination: string;
  } | null>(null);
  useLayoutEffect(() => {
    const move = activeMove.current;
    if (move && dateString !== move.origin && dateString !== move.destination) {
      activeMove.current = null;
    }
  }, [dateString]);
  const monthMounted = useRef(false);
  useLayoutEffect(() => {
    monthMounted.current = true;
    return () => {
      monthMounted.current = false;
      activeMove.current = null;
    };
  }, []);
  const getEventDate = (event: GridEvent) =>
    event.isAllDay
      ? event.startDate.slice(0, 10)
      : inEffectiveTimeZone(event.startDate, timeZone).format(DATE_FORMAT);
  const onMonthMoveApplied = (event: GridEvent) => {
    if (!monthMounted.current || !event.startDate || !event._id) return;
    const start = getEventDate(event);
    // A multi-day event that still covers this day keeps the agenda here,
    // instead of jumping to its first day (often in another week or month).
    const staysHere =
      event.isAllDay &&
      event.endDate &&
      start <= dateString &&
      dateString < event.endDate.slice(0, 10);
    const destination = staysHere ? dateString : start;
    activeMove.current = { event, origin: dateString, destination };
    setMoveNotice({
      date: destination,
      text: `Moved to ${dayjs.utc(start).format("dddd, MMMM D")}. Undo in the command palette.`,
    });
    openDate(destination, event._id);
  };
  const onMonthMoveRolledBack = (original: GridEvent, moved: GridEvent) => {
    const move = activeMove.current;
    if (!monthMounted.current || move?.event !== moved) return;
    activeMove.current = null;
    if (!original.startDate || !original._id) return;
    const rollbackDate = getEventDate(original);
    const currentPath = router.history.location.pathname;
    if (
      currentPath !== `${ROOT_ROUTES.MONTH}/${move.destination}` &&
      currentPath !== `${ROOT_ROUTES.MONTH}/${move.origin}`
    )
      return;
    setMoveNotice({
      date: rollbackDate,
      text: "Move couldn’t be saved. Event restored.",
    });
    openDate(rollbackDate, original._id);
  };
  // A mouse drop leaves the view as it is: opening the day's agenda after
  // each one resized the grid under the pointer. An agenda that is already
  // open follows the event, as it does for the keyboard.
  const onMonthDrop = (event: GridEvent) => {
    if (isAgendaOpen) {
      onMonthMoveApplied(event);
      return;
    }
    if (!monthMounted.current || !event.startDate) return;
    setDropAnnouncement(
      `Moved to ${dayjs.utc(getEventDate(event)).format("dddd, MMMM D")}.`,
    );
  };
  useMonthEventShortcuts({
    gridRef,
    agendaRef,
    occurrences,
    selected,
    onNudgeApplied: onMonthMoveApplied,
    onNudgeRolledBack: onMonthMoveRolledBack,
  });
  const canCreate = useCallback(
    () => !calendarsLoading && !useDraftStore.getState().gridDraft,
    [calendarsLoading],
  );
  const createTimed = useCallback(() => {
    if (!currentRange.current && canCreate())
      createTimedDraft(selected, "createShortcut", defaultCalendar?.id);
  }, [canCreate, defaultCalendar?.id, selected]);
  const focusRangeDate = (date: string) => {
    expectedRangeDates.current.add(date);
    if (date === dateString) {
      focusGrid();
    } else {
      focusGridFrom.current = dateString;
    }
    // Even when it equals the rendered date, a newer URL can be pending.
    select(date);
  };
  const createAllDay = useCallback(() => {
    if (!canCreate() || currentRange.current) return;
    if (isWriteLockedAtIntent()) {
      promptShortcutUpgrade({
        featureArea: "event_creation",
        source: "keyboard",
      });
      return;
    }
    setAgendaDate(null);
    expectedRangeDates.current.add(dateString);
    setRangeSession({
      origin: dateString,
      range: { fixed: dateString, moving: dateString },
      source: getEventRepositorySourceSnapshot(),
    });
    focusGrid();
  }, [canCreate, dateString, focusGrid, setRangeSession]);
  const cancelRange = (notice?: string) => {
    const session = currentRange.current;
    if (!session) return;
    setRangeSession(null);
    if (notice) setRangeNotice(notice);
    if (session.edit) openDate(session.origin, session.edit.event.id);
    else focusRangeDate(session.origin);
  };
  const confirmRange = async () => {
    const session = currentRange.current;
    if (
      !session ||
      confirmingRange.current ||
      !canCreate() ||
      isAppLocked() ||
      isFloatingLayerOpen()
    )
      return;
    if (
      session.source !== getEventRepositorySourceSnapshot() ||
      isWriteLockedAtIntent()
    ) {
      cancelRange("Calendar access changed. The date selection was canceled.");
      return;
    }
    if (session.edit) {
      confirmingRange.current = session;
      setCheckingRange(true);
      let latest: Event | undefined;
      try {
        const refreshed = await queryClient.fetchQuery({
          ...weekEventsQueryOptions({
            ...monthQueryRange(monthWindow(session.origin), timeZone),
            source: session.source,
            calendarIds,
          }),
          staleTime: 0,
          retry: false,
        });
        latest = refreshed.entities[session.edit.event.id];
      } catch {
        if (currentRange.current === session)
          setRangeNotice("Couldn’t check the event. Try again.");
        return;
      } finally {
        if (confirmingRange.current === session) {
          confirmingRange.current = null;
          setCheckingRange(false);
        }
      }
      if (currentRange.current !== session) return;
      const latestCalendars = buildCalendarLookup(
        queryClient.getQueryData<Calendar[]>(calendarQueryKeys.all),
      );
      if (
        session.source !== getEventRepositorySourceSnapshot() ||
        isWriteLockedAtIntent() ||
        !latest ||
        !monthRangeEditStillMatches(session.edit.event, latest) ||
        (session.source === "remote" &&
          !latestCalendars.has(latest.calendarId)) ||
        isGridEventScheduleLocked(latestCalendars, {
          calendarId: latest.calendarId,
          isBusy: latest.content.kind === "busy",
          isProviderManaged: latest.providerManaged,
        })
      ) {
        cancelRange(
          "This event changed or is no longer editable. No changes were made.",
        );
        return;
      }
      saveRangeEdit(session, session.edit.gridEvent);
      return;
    }
    if (!canCreate() || isAppLocked() || isFloatingLayerOpen()) return;
    const { start, exclusiveEnd } = monthAllDayBounds(session.range);
    setRangeSession(null);
    draftActions.startGridDraft({
      activity: "createShortcut",
      draft: createGridEventDraft(
        allDayGridSchedule(start, exclusiveEnd),
        EventIdSchema.parse(createObjectIdString()),
        defaultCalendar?.id,
      ),
    });
  };
  // Enter saves the new dates straight away, like an edge nudge in Week,
  // and leaves the event focused on the day whose edge just moved.
  const saveRangeEdit = (session: RangeSession, gridEvent: GridEvent) => {
    if (!canCreate() || isAppLocked() || isFloatingLayerOpen()) return;
    const { start, exclusiveEnd } = monthAllDayBounds(session.range);
    const id = gridEvent._id;
    const focusDate = session.range.moving;
    if (
      !id ||
      (gridEvent.startDate === start && gridEvent.endDate === exclusiveEnd)
    ) {
      cancelRange();
      return;
    }
    setRangeSession(null);
    let started = true;
    started = updateEvent(
      {
        event: { ...gridEvent, startDate: start, endDate: exclusiveEnd },
        scopeAsk: "deferred",
      },
      true,
      {
        onOptimisticApplied: () => {
          queueMicrotask(() => {
            if (started) openDate(focusDate, id);
          });
        },
      },
    );
    if (started) recurrenceScopeOpportunityActions.settle();
    else openDate(session.origin, id);
  };
  const createAt = (startTime: Dayjs) => {
    if (currentRange.current || !canCreate()) return;
    if (isWriteLockedAtIntent()) {
      promptShortcutUpgrade({
        featureArea: "event_creation",
        source: "keyboard",
      });
      return;
    }
    startTimedDraftAt(
      startTime.format(),
      timedDraftEnd(startTime).format(),
      "createShortcut",
      defaultCalendar?.id,
    );
  };
  useEffect(() => {
    const offTimed = onViewCommand("CREATE_TIMED_DRAFT", createTimed);
    const offAllDay = onViewCommand("CREATE_ALLDAY_DRAFT", createAllDay);
    return () => {
      offTimed();
      offAllDay();
    };
  }, [createAllDay, createTimed]);

  useAppShortcutUp("J", previousPeriod, { shortcutId: "nav-previous" });
  useAppShortcutUp("K", nextPeriod, { shortcutId: "nav-next" });
  useAppShortcutUp("T", goToToday, { shortcutId: "nav-today" });
  useAppShortcutUp("C", createTimed, {
    ...WRITE_CREATE_SHORTCUT,
    shortcutId: "create-timed",
  });
  useAppShortcutUp(
    "Shift+C",
    () => {
      createAllDay();
      shortcutHintProgressActions.demonstrate("month-create-all-day");
    },
    {
      ...WRITE_CREATE_SHORTCUT,
      shortcutId: "create-allday",
    },
  );

  const { announcement, dayJump, handleCalendarKey, resetJump, typedTime } =
    useMonthKeys({
      isFormOpen,
      isPickingRange: rangeSession !== null,
      isAgendaOpen,
      selected,
      maxDay: selected.daysInMonth(),
      agendaLength: agendaOccurrences.length,
      dayEventCount: occurrences.get(dateString)?.length ?? 0,
      activeCalendarFocus: () => {
        const active = document.activeElement;
        return (
          active === document.body ||
          Boolean(
            gridRef.current?.contains(active) ||
              agendaRef.current?.contains(active),
          )
        );
      },
      isAgendaTarget: (target) =>
        target instanceof Node && Boolean(agendaRef.current?.contains(target)),
      onPage: (direction) => {
        setAgendaDate(null);
        if (direction === -1) previousPeriod();
        else nextPeriod();
      },
      onStep: (days) => {
        setAgendaDate(null);
        focusGridFrom.current = dateString;
        step(days);
      },
      onRowEdge: (edge) => {
        const row = window.weeks.find((week) => week.includes(dateString));
        const target = edge === "start" ? row?.[0] : row?.at(-1);
        if (!target || target === dateString) return;
        setAgendaDate(null);
        focusGridFrom.current = dateString;
        select(target);
      },
      onOpenDate: () => {
        if (isAgendaOpen) {
          focusOccurrence(activeId ?? agendaOccurrences[0]?.id ?? null);
        } else {
          openDate(dateString);
          shortcutHintProgressActions.demonstrate("month-open-day");
        }
      },
      onJumpDate: (day) => {
        const date = `${window.monthKey}-${String(day).padStart(2, "0")}`;
        agendaTrigger.current = null;
        setMoveNotice(null);
        setAgendaDate(null);
        if (date === dateString) {
          select(date);
          requestAnimationFrame(focusGrid);
          return;
        }
        focusGridFrom.current = dateString;
        select(date);
      },
      onJumpEvent: (i) => focusOccurrence(agendaOccurrences[i]?.id ?? null),
      onGridEvent: (i) => {
        const item = occurrences.get(dateString)?.[i];
        if (item) openDate(dateString, item.id);
      },
      onStepEvent: (direction) => {
        const index = agendaOccurrences.findIndex(
          (item) => item.id === activeId,
        );
        const next =
          agendaOccurrences[
            Math.min(
              Math.max(0, index + direction),
              agendaOccurrences.length - 1,
            )
          ];
        if (next) focusOccurrence(next.id);
      },
      onCloseAgenda: closeAgenda,
      onCreateAt: (start) => {
        createAt(start);
        shortcutHintProgressActions.demonstrate("month-type-time");
      },
    });

  const adjustAllDayDates = () => {
    if (
      currentRange.current ||
      isFormOpen ||
      isAppLocked() ||
      isFloatingLayerOpen()
    )
      return false;
    const item = agendaOccurrences.find(({ id }) => id === activeId);
    if (
      !item?.event.isAllDay ||
      !canCreate() ||
      isWriteLockedAtIntent() ||
      isGridEventScheduleLocked(calendarLookup, item.event)
    )
      return false;
    const sourceEvent = findEventInCache(queryClient, item.id, source);
    if (sourceEvent?.schedule.kind !== "allDay") return false;
    const { start, end } = sourceEvent.schedule;
    resetJump();
    const last = end > start ? shiftMonthRangeDate(end, -1) : start;
    setAgendaDate(null);
    expectedRangeDates.current.add(dateString);
    setRangeSession({
      origin: dateString,
      range: { fixed: start, moving: last },
      edit: { event: sourceEvent, gridEvent: item.event },
      source,
    });
    focusRangeDate(last);
    return true;
  };

  const canAdjustFocusedDates = Boolean(
    canNudgeFocused && focusedOccurrence?.event.isAllDay,
  );
  const statusHint = dayJump
    ? MONTH_DATE_JUMP_HINT_PARTS
    : canNudgeFocused && !isFormOpen && !rangeSession
      ? MONTH_MOVE_A_DAY_HINT_PARTS
      : undefined;

  const eventsById = useMemo(() => {
    const byId = new Map<string, GridEvent>();
    for (const items of occurrences.values()) {
      for (const { id, event } of items) {
        if (!byId.has(id)) byId.set(id, event);
      }
    }
    return byId;
  }, [occurrences]);
  const createRange = (start: string, end: string) => {
    if (
      !canCreate() ||
      currentRange.current ||
      isAppLocked() ||
      isFloatingLayerOpen() ||
      isWriteLockedAtIntent() ||
      useDraftStore.getState().gridDraft
    )
      return;
    openDate(start);
    draftActions.startGridDraft({
      activity: "gridClick",
      draft: createGridEventDraft(
        allDayGridSchedule(start, end),
        EventIdSchema.parse(createObjectIdString()),
        defaultCalendar?.id,
      ),
    });
  };

  const handleRangeKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (
      event.isDefaultPrevented() ||
      event.nativeEvent.isComposing ||
      isFormOpen ||
      isAppLocked() ||
      isFloatingLayerOpen() ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    )
      return;
    const claim = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    const session = currentRange.current;
    if (!session) {
      if (
        !(
          event.shiftKey &&
          event.key === "Enter" &&
          agendaRef.current?.contains(document.activeElement)
        )
      )
        return;
      if (adjustAllDayDates()) claim();
      return;
    }
    if (event.key === "Escape") {
      claim();
      cancelRange();
      return;
    }
    if (!gridRef.current?.contains(document.activeElement)) return;
    if (
      !event.shiftKey &&
      event.key === "Enter" &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      claim();
      void confirmRange();
      return;
    }
    // Tab picks the edge, like edge focus in Week; arrows move only it.
    const delta = RANGE_STEPS[event.key];
    if (delta === undefined && event.key !== "Tab") return;
    claim();
    const range =
      delta === undefined
        ? toggleMonthRangeEdge(session.range)
        : {
            ...session.range,
            moving: shiftMonthRangeDate(session.range.moving, delta),
          };
    setRangeSession({ ...session, range });
    focusRangeDate(range.moving);
  };

  return (
    <ContextMenuWrapper
      id="month-context-menu"
      disabled={isFormOpen || Boolean(rangeSession)}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: The wrapper delegates keys to focusable calendar and agenda children. */}
      <div
        className="flex h-screen w-screen overflow-hidden"
        onKeyDown={rangeSession ? undefined : handleCalendarKey}
        onKeyDownCapture={handleRangeKey}
      >
        <CommandPalette
          currentView="month"
          onGoToToday={goToToday}
          onGoToCalendarDate={(date) => {
            changeDate(date);
            if (date === dateString) requestAnimationFrame(focusGrid);
          }}
          onShowShortcuts={viewActions.toggleShortcuts}
          onShowWelcomeGuide={welcomeGuideActions.open}
          placeholder={COMMAND_PALETTE_PLACEHOLDER}
        />
        <Dedication />
        <main
          id={ID_MAIN}
          ref={mainRef}
          className="flex h-screen min-w-0 flex-1 select-none flex-col overflow-hidden bg-background pt-5 pl-2 sm:pl-4 xl:pl-8"
        >
          <CalendarHeader
            view="month"
            label={window.label}
            onPrev={previousPeriod}
            onNext={nextPeriod}
            onToday={goToToday}
            emphasizeDayLabel={dateString === today}
            prevLabel="Previous month"
            nextLabel="Next month"
            hints={
              rangeSession ? (
                <MonthAllDayRangeControls
                  range={rangeSession.range}
                  editing={Boolean(rangeSession.edit)}
                  checking={checkingRange}
                  onChooseEdge={(edge) => {
                    const session = currentRange.current;
                    if (!session || checkingRange) return;
                    const range = chooseMonthRangeEdge(session.range, edge);
                    setRangeSession({ ...session, range });
                    focusRangeDate(range.moving);
                  }}
                  onConfirm={() => void confirmRange()}
                  onCancel={() => cancelRange()}
                />
              ) : undefined
            }
          />
          <CalendarConnectionBannerGate />
          <NotificationPermissionBannerGate />
          <TimezoneMismatchBannerGate />
          <DemoEventsBannerGate range={toDemoEventsRange(start, end)} />
          <div className="relative flex min-h-0 flex-1 flex-col" ref={gridRef}>
            <p className="sr-only" role="status">
              {announcement ||
                (isPending || isPlaceholderData
                  ? "Loading month events."
                  : dropAnnouncement)}
            </p>
            {isError && (
              <div className="absolute top-0 right-4 z-10 rounded border border-border bg-surface p-2 text-sm text-text">
                Couldn’t load all events.{" "}
                <button
                  className="c-focus-ring underline"
                  type="button"
                  onClick={() => void refetch()}
                >
                  Retry
                </button>
              </div>
            )}
            {typedTime && (
              <output className="absolute top-0 right-4 z-10 rounded border border-border bg-surface px-2 text-sm text-text">
                {typedTime}
              </output>
            )}
            {rangeNotice && (
              <p className="px-2 py-1 text-sm text-text-muted" role="status">
                {rangeNotice}
              </p>
            )}
            <MonthPointerGestureLayer
              gridRef={gridRef}
              eventsById={eventsById}
              // An open draft is checked when a press starts: one with nothing
              // to lose gives way to the drag, the same as Week and Day.
              enabled={!rangeSession && !dayJump}
              onCreateRange={createRange}
              onNudgeApplied={onMonthDrop}
              onNudgeRolledBack={onMonthMoveRolledBack}
              onPage={(direction) =>
                direction === 1 ? nextPeriod() : previousPeriod()
              }
            />
            <MonthGrid
              window={window}
              occurrences={gridOccurrences}
              calendarLookup={calendarLookup}
              selectedDate={dateString}
              allDayRange={rangeBounds ?? undefined}
              rangeEdge={
                rangeSession && monthRangeEdge(rangeSession.range)
                  ? {
                      date: rangeSession.range.moving,
                      label:
                        monthRangeEdge(rangeSession.range) === "start"
                          ? "Start"
                          : "End",
                    }
                  : undefined
              }
              today={today}
              onSelectDate={(date) => {
                resetJump();
                const session = currentRange.current;
                if (session) {
                  setRangeSession({
                    ...session,
                    range: { ...session.range, moving: date },
                  });
                  focusRangeDate(date);
                } else {
                  changeDate(date);
                }
              }}
              onOpenDate={(date) => {
                const trigger = document.activeElement;
                agendaTrigger.current =
                  trigger instanceof HTMLElement &&
                  trigger.hasAttribute("data-month-overflow")
                    ? trigger
                    : null;
                resetJump();
                openDate(date);
              }}
              onOpenEvent={openOccurrence}
              dayJump={dayJump}
              draftId={draftId}
              onSelectedCell={setSelectedCell}
            />
          </div>
        </main>
        <ResizableSidebarPanel
          isOpen={isSidebarOpen || isFormOpen || isAgendaOpen}
        >
          <Sidebar
            calendarDate={selected}
            pickerHighlightsVisibleRange={false}
            viewStart={start}
            viewEnd={end}
            onSelectDate={(date) => changeDate(date.format(DATE_FORMAT))}
            eventDetails={<SidebarEventDetails />}
            shortcutsViewLabel="Month"
            statusHint={statusHint}
            shortcutSections={getShortcutMenuSections({
              view: "month",
              isFormOpen,
              isTrialing,
              isViewingCurrentPeriod: dateString === today,
            })}
            calendarContent={
              isAgendaOpen && agendaDate ? (
                <MonthAgenda
                  date={agendaDate}
                  occurrences={agendaOccurrences}
                  focusedId={activeId}
                  onAdjustDates={
                    canAdjustFocusedDates ? adjustAllDayDates : undefined
                  }
                  canCreate={canShowWriteHints}
                  moveNotice={
                    moveNotice?.date === agendaDate
                      ? moveNotice.text
                      : undefined
                  }
                  onClose={() => {
                    resetJump();
                    closeAgenda();
                  }}
                  onNextDay={() => shiftAgendaDay(1)}
                  onPreviousDay={() => shiftAgendaDay(-1)}
                  onCreateTimed={createTimed}
                  onCreateAllDay={createAllDay}
                  onFocus={setFocusedId}
                  onOpen={(item) => openOccurrence(agendaDate, item)}
                  agendaRef={setAgendaElement}
                />
              ) : undefined
            }
          />
        </ResizableSidebarPanel>
        <DiscardUnsavedChangesDialog
          isOpen={blocker.status === "blocked"}
          onCancel={() => {
            focusGridFrom.current = null;
            cancelPendingNavigation();
            blocker.reset?.();
          }}
          onDiscard={() => {
            draftActions.discard();
            blocker.proceed?.();
          }}
        />
      </div>
    </ContextMenuWrapper>
  );
}
