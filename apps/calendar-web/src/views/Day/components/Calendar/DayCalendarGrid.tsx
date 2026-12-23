import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type CalendarId,
  CalendarIdSchema,
} from "@core/types/domain-primitives";
import dayjs, { type Dayjs } from "@core/util/date/dayjs";
import { shouldShowContextualLoadError } from "@web/api/util/api.util";
import { useConnectGoogle } from "@web/auth/providers/useConnectProvider";
import { GridOfferedWindows } from "@web/availability/GridOfferedWindows";
import { useCalendarsQuery } from "@web/calendars/calendar.query";
import { getWritableCalendars } from "@web/calendars/calendar.util";
import {
  useConnectedAccounts,
  useDefaultTargetCalendar,
} from "@web/calendars/useDefaultTargetCalendar";
import { type GridEvent } from "@web/common/types/web.event.types";
import { onViewCommand } from "@web/common/utils/dom/view-command-bus";
import {
  createAlldayDraft,
  createTimedDraft,
  startTimedDraftAt,
  timedDraftEnd,
} from "@web/common/utils/draft/draft.util";
import { type GridEventDraft } from "@web/events/event-draft.types";
import {
  createGridEventDraftFromGridEvent,
  getGridDraftId,
} from "@web/events/grid-event-draft.adapter";
import { withoutHiddenEventId } from "@web/events/hidden/hidden-event-id";
import { useHiddenEventIds } from "@web/events/hidden/hidden-events.query";
import { useDayEventViewModel } from "@web/events/queries/useDayEventsQuery";
import {
  draftActions,
  selectGridDraft,
  useDraftStore,
} from "@web/events/stores/draft.store";
import { EventGrid, isEventGridLoading } from "@web/grid/components/EventGrid";
import { GridBusyPeriods } from "@web/grid/components/GridBusyPeriods";
import { eventGridFirstImportFlags } from "@web/grid/event-grid-import-overlay";
import { EVENT_WIDTH_MINIMUM } from "@web/grid/grid.constants";
import { useGridMarginLeft } from "@web/grid/grid-margin";
import { useGridMeasurements } from "@web/grid/hooks/useGridMeasurements";
import { useGridPointerDraft } from "@web/grid/hooks/useGridPointerDraft";
import { withAllDayColumnTints } from "@web/grid/utils/allDayColumnTint.util";
import {
  allDayHiddenCountsByColumn,
  isAllDayLaneFolded,
} from "@web/grid/utils/allDayRowHeight.util";
import { EditSequenceMenu } from "@web/shortcuts/edit-sequence/EditSequenceMenu";
import { PageJumpHints } from "@web/shortcuts/page-jump/PageJumpHints";
import {
  buildDayPageJumpTargets,
  dayColumnJumpDigits,
} from "@web/shortcuts/page-jump/page-jump.targets";
import { QuickTimeSlots } from "@web/shortcuts/quick-time/QuickTimeSlots";
import {
  buildQuickTimeSlots,
  timedEventsToBusyIntervals,
} from "@web/shortcuts/quick-time/quick-time.util";
import {
  eventJumpActions,
  useEventJumpStore,
} from "@web/shortcuts/shift-hint/event-jump.store";
import { ShiftHintOverlay } from "@web/shortcuts/shift-hint/ShiftHintOverlay";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { useDateInView } from "@web/views/Day/hooks/navigation/useDateInView";
import { useDateNavigation } from "@web/views/Day/hooks/navigation/useDateNavigation";
import { useDayEventNudgeShortcuts } from "@web/views/Day/hooks/shortcuts/useDayEventNudgeShortcuts";
import { dayEventQueryRange } from "@web/views/Day/util/day-window.util";
import { useToday } from "@web/views/Week/hooks/useToday";
import { DayCalendarColumnHeaders } from "./DayCalendarColumnHeaders";
import { useDayCalendarContextMenu } from "./DayCalendarContextMenu";
import {
  DayCalendarAllDayEventsLayer,
  DayCalendarTimedEventsLayer,
} from "./DayCalendarEventLayers";
import { assignDayAllDayEventRows } from "./dayAllDayRows.util";
import { getFocusedDayColumnCalendarId } from "./dayCalendarColumnFocus.util";
import {
  addVisibleDraftEvent,
  getCalendarEventIdSet,
} from "./dayCalendarDraft.util";
import { useDayCalendarColumns } from "./useDayCalendarColumns";
import { useDayCalendarScrollToNow } from "./useDayCalendarScrollToNow";

export function DayCalendarGrid() {
  const dateInView = useDateInView();
  const { navigateToDate } = useDateNavigation();
  const { today } = useToday();
  const { data: calendars = [], isPending: isCalendarsPending } =
    useCalendarsQuery();
  // Seed shortcuts with the form's default create target, not day-column order.
  const defaultTargetCalendarId =
    useDefaultTargetCalendar(calendars)?.id ?? null;
  const { startDate, endDate } = dayEventQueryRange(dateInView);
  const {
    allDayEvents,
    data: dayEventsData,
    error: eventsError,
    events: dayEvents,
    isError: isErrorEvents,
    isAwaitingSignIn,
    isFetching,
    isPending,
    refetch,
    timedEvents,
  } = useDayEventViewModel({ startDate, endDate });
  // Session expiry already opens the login modal — don't also show
  // "Couldn't load events" / Retry for the same failure.
  const showEventsLoadError = shouldShowContextualLoadError(
    isErrorEvents,
    eventsError,
    dayEventsData !== undefined,
  );
  const isLoadingEvents = isEventGridLoading(
    isPending,
    showEventsLoadError,
    isFetching,
    isAwaitingSignIn,
  );
  const { connection, refresh, state: googleState } = useConnectGoogle();
  const { isImportingEmpty, isImportFailed } = eventGridFirstImportFlags({
    connection,
    googleState,
    hasVisibleEvents: dayEvents.length > 0,
    queryReady: !isPending && !showEventsLoadError,
  });
  const {
    calendarColumnIndexById,
    displayedAllDayEvents,
    displayedCalendars,
    displayedTimedEvents,
    getCalendarColumnIndex,
    isDisplayedEvent,
    visibleDates,
  } = useDayCalendarColumns({ allDayEvents, dateInView, timedEvents });
  const connectedAccounts = useConnectedAccounts();
  const writableCalendarIds = useMemo(
    () =>
      new Set<string>(
        getWritableCalendars(displayedCalendars, {
          hasConnectedAccount: connectedAccounts.length > 0,
        }).map((calendar) => calendar.id),
      ),
    [connectedAccounts.length, displayedCalendars],
  );
  const resolvePointerCalendar = useCallback(
    (key: string | undefined) => {
      if (displayedCalendars.length === 0) return defaultTargetCalendarId;
      const parsed = CalendarIdSchema.safeParse(key);
      return parsed.success && writableCalendarIds.has(parsed.data)
        ? parsed.data
        : false;
    },
    [defaultTargetCalendarId, displayedCalendars.length, writableCalendarIds],
  );
  const createAtGridSlot = useGridPointerDraft(
    defaultTargetCalendarId,
    isCalendarsPending,
    resolvePointerCalendar,
  );
  const pageJumpTargets = useMemo(
    () => buildDayPageJumpTargets(displayedCalendars, connectedAccounts),
    [connectedAccounts, displayedCalendars],
  );
  const pageJumpDigitByCalendarId = useMemo(
    () => dayColumnJumpDigits(pageJumpTargets),
    [pageJumpTargets],
  );
  const marginLeft = useGridMarginLeft();
  const dayGridMinWidth =
    displayedCalendars.length > 0
      ? marginLeft + displayedCalendars.length * EVENT_WIDTH_MINIMUM
      : undefined;
  const [focusedColumnKey, setFocusedColumnKey] = useState<string | null>(null);
  const { gridRefs, measurements } = useGridMeasurements({
    visibleDateCount: visibleDates.length,
  });
  const gridDraft = useDraftStore(selectGridDraft);
  const hiddenEventIds = useHiddenEventIds();
  // Strip height must include the all-day draft: layer rendering used to
  // re-stack with the draft while EventGrid still sized from saved events only.
  const savedAllDayEventIds = useMemo(
    () => getCalendarEventIdSet(displayedAllDayEvents),
    [displayedAllDayEvents],
  );
  const { allDayEvents: renderedAllDayEvents, rowsCount: allDayRowsCount } =
    useMemo(() => {
      const withDraft = addVisibleDraftEvent({
        draft: gridDraft,
        events: displayedAllDayEvents,
        isAllDay: true,
        visibleDates,
      }).filter(isDisplayedEvent);
      return assignDayAllDayEventRows(
        withDraft,
        getCalendarColumnIndex,
        withoutHiddenEventId(
          hiddenEventIds,
          gridDraft ? getGridDraftId(gridDraft) : undefined,
        ),
      );
    }, [
      displayedAllDayEvents,
      hiddenEventIds,
      getCalendarColumnIndex,
      gridDraft,
      isDisplayedEvent,
      visibleDates,
    ]);

  const allDayHiddenCounts = useMemo(
    () =>
      allDayHiddenCountsByColumn(
        visibleDates.length,
        renderedAllDayEvents,
        (event) => [getCalendarColumnIndex(event)],
      ),
    [getCalendarColumnIndex, renderedAllDayEvents, visibleDates.length],
  );
  const allDayDraftId = gridDraft ? getGridDraftId(gridDraft) : undefined;
  const allDayForceExpanded = useMemo(
    () =>
      allDayDraftId !== undefined &&
      isAllDayLaneFolded(
        renderedAllDayEvents.find((event) => event._id === allDayDraftId),
      ),
    [allDayDraftId, renderedAllDayEvents],
  );

  const tintedVisibleDates = useMemo(
    () => withAllDayColumnTints(visibleDates, renderedAllDayEvents, "calendar"),
    [renderedAllDayEvents, visibleDates],
  );

  useDayCalendarScrollToNow(gridRefs.mainGridRef);

  const openGridDraftForm = useCallback((draft: GridEventDraft) => {
    draftActions.startGridDraft({ activity: "gridClick", draft });
  }, []);

  const openEventFormForEvent = useCallback(
    (event: GridEvent) => {
      if (!event._id) {
        return;
      }

      const { gridDraft: currentDraft } = useDraftStore.getState();
      if (currentDraft && getGridDraftId(currentDraft) === event._id) {
        // Form-closed place-create (and other live drafts): open details
        // without reseeding the draft from the card.
        draftActions.setFormOpen(true);
        return;
      }

      const sourceEvent = dayEvents.find(
        (candidate) => candidate.id === event._id,
      );
      const draft = createGridEventDraftFromGridEvent(event, sourceEvent);
      if (!draft) {
        return;
      }

      openGridDraftForm(draft);
    },
    [dayEvents, openGridDraftForm],
  );

  // timedEvents/allDayEvents are the same GridEvent objects the grid
  // layers render from (assembled once in event.view-model.ts), so the
  // context menu/right-click lookup reuses them directly instead of
  // re-deriving a fresh GridEvent from `dayEvents` (Event[]).
  const dayGridEventsById = useMemo(() => {
    const map = new Map<string, GridEvent>();
    for (const gridEvent of [
      ...displayedTimedEvents,
      ...displayedAllDayEvents,
    ]) {
      if (gridEvent._id) map.set(gridEvent._id, gridEvent);
    }
    return map;
  }, [displayedAllDayEvents, displayedTimedEvents]);

  const getDayEventById = useCallback(
    (eventId: string): GridEvent | null =>
      dayGridEventsById.get(eventId) ?? null,
    [dayGridEventsById],
  );

  const { contextMenu, handleContextMenu } = useDayCalendarContextMenu({
    getDayEventById,
    onOpenEvent: openEventFormForEvent,
  });

  const resolveShortcutCalendarId = useCallback((): CalendarId | null => {
    const focusedColumnId = getFocusedDayColumnCalendarId();
    if (focusedColumnId && writableCalendarIds.has(focusedColumnId)) {
      const parsed = CalendarIdSchema.safeParse(focusedColumnId);
      if (parsed.success) return parsed.data;
    }
    return defaultTargetCalendarId;
  }, [defaultTargetCalendarId, writableCalendarIds]);

  const openShortcutDraft = useCallback(
    (createDraft: () => void, openForm = true) => {
      if (gridDraft) {
        return;
      }
      // Avoid locking in calendarId: null while the calendars query is still
      // loading; the form would show the default once data arrives.
      if (isCalendarsPending && !defaultTargetCalendarId) {
        return;
      }

      createDraft();
      if (openForm) {
        draftActions.setFormOpen(true);
      }
    },
    [defaultTargetCalendarId, gridDraft, isCalendarsPending],
  );

  const createAllDayDraftFromShortcut = useCallback(() => {
    // A parked selection can point at a specific day; honor it
    // over the day in view, then spend the intent.
    const pointerDateKey = useEventJumpStore.getState().pointerDraftDateKey;
    const start = pointerDateKey
      ? dayjs(pointerDateKey).tz(getEffectiveTimeZone(), true)
      : dateInView;

    openShortcutDraft(() =>
      createAlldayDraft(start, "createShortcut", resolveShortcutCalendarId()),
    );
    eventJumpActions.setPointerDraftIntent(null);
  }, [dateInView, openShortcutDraft, resolveShortcutCalendarId]);

  const createTimedDraftFromShortcut = useCallback(
    () =>
      openShortcutDraft(() =>
        createTimedDraft(
          dateInView,
          "createShortcut",
          resolveShortcutCalendarId(),
        ),
      ),
    [dateInView, openShortcutDraft, resolveShortcutCalendarId],
  );

  // Form stays closed so Shift+Arrow can keep repositioning; Enter opens it.
  // Existing-draft / focus guards also live in useGridEventEditShortcuts.
  const placeTimedDraftFromShortcut = useCallback(
    () =>
      openShortcutDraft(
        () =>
          createTimedDraft(
            dateInView,
            "keyboardPlace",
            resolveShortcutCalendarId(),
          ),
        false,
      ),
    [dateInView, openShortcutDraft, resolveShortcutCalendarId],
  );
  // Typed-time create lands on the day being viewed, form closed and card
  // focused, matching placeTimedDraftFromShortcut above.
  const createDraftAtTime = useCallback(
    (start: Dayjs) =>
      openShortcutDraft(
        () =>
          startTimedDraftAt(
            start.format(),
            timedDraftEnd(start).format(),
            "keyboardPlace",
            resolveShortcutCalendarId(),
          ),
        false,
      ),
    [openShortcutDraft, resolveShortcutCalendarId],
  );

  const getQuickTimeDay = useCallback(() => dateInView, [dateInView]);
  const visibleDays = useMemo(() => [dateInView], [dateInView]);

  const { getEditSequenceAnchor, shiftHints } = useDayEventNudgeShortcuts({
    allDayEvents: displayedAllDayEvents,
    createDraftAtTime,
    getQuickTimeDay,
    navigateToDate,
    placeTimedDraft: placeTimedDraftFromShortcut,
    timedEvents: displayedTimedEvents,
    visibleDays,
  });

  // The placeholder sits in the column the draft would land in - the calendar
  // resolveShortcutCalendarId picks. Occupancy is checked across every column,
  // so a slot busy on any calendar shows no chip; conservative, and it keeps
  // chips off cards regardless of which column they are in.
  const quickTimeSlots = useMemo(
    () =>
      buildQuickTimeSlots({
        busy: timedEventsToBusyIntervals(displayedTimedEvents),
        targetDay: dateInView,
      }),
    [dateInView, displayedTimedEvents],
  );

  const quickTimeCalendarId = resolveShortcutCalendarId();
  const quickTimeColumnIndex = quickTimeCalendarId
    ? calendarColumnIndexById.get(quickTimeCalendarId)
    : undefined;

  // onViewCommand returns its own unsubscribe and emitViewCommand reads the
  // listener set at emit time, so re-subscribing when the handler identity
  // changes is safe — no latest-ref mirror needed.
  useEffect(() => {
    const unsubscribeCreateAllDayDraft = onViewCommand(
      "CREATE_ALLDAY_DRAFT",
      createAllDayDraftFromShortcut,
    );
    const unsubscribeCreateTimedDraft = onViewCommand(
      "CREATE_TIMED_DRAFT",
      createTimedDraftFromShortcut,
    );
    return () => {
      unsubscribeCreateAllDayDraft();
      unsubscribeCreateTimedDraft();
    };
  }, [createAllDayDraftFromShortcut, createTimedDraftFromShortcut]);
  const allDayEventsLayer = useMemo(
    () => (
      <DayCalendarAllDayEventsLayer
        events={renderedAllDayEvents}
        getCalendarColumnIndex={getCalendarColumnIndex}
        draft={gridDraft}
        measurements={measurements}
        onOpenEvent={openEventFormForEvent}
        savedEventIds={savedAllDayEventIds}
        visibleDates={visibleDates}
      />
    ),
    [
      getCalendarColumnIndex,
      gridDraft,
      measurements,
      openEventFormForEvent,
      renderedAllDayEvents,
      savedAllDayEventIds,
      visibleDates,
    ],
  );
  const timedEventsLayer = useMemo(
    () => (
      <>
        <GridBusyPeriods
          calendarColumnIndexById={calendarColumnIndexById}
          measurements={measurements}
          range={{ start: startDate, end: endDate }}
          visibleDates={visibleDates}
        />
        <QuickTimeSlots
          columnIndex={quickTimeColumnIndex}
          measurements={measurements}
          slots={quickTimeSlots}
          visibleDates={visibleDates}
        />
        <DayCalendarTimedEventsLayer
          events={displayedTimedEvents}
          getCalendarColumnIndex={getCalendarColumnIndex}
          isDisplayedEvent={isDisplayedEvent}
          draft={gridDraft}
          measurements={measurements}
          onOpenEvent={openEventFormForEvent}
          visibleDates={visibleDates}
        />
        <GridOfferedWindows
          measurements={measurements}
          visibleDates={visibleDates}
        />
      </>
    ),
    [
      calendarColumnIndexById,
      displayedTimedEvents,
      endDate,
      gridDraft,
      getCalendarColumnIndex,
      isDisplayedEvent,
      measurements,
      openEventFormForEvent,
      quickTimeColumnIndex,
      quickTimeSlots,
      startDate,
      visibleDates,
    ],
  );

  return (
    <section
      aria-label="Calendar agenda"
      className="flex h-full min-w-xs flex-1 flex-col bg-background px-0.5 pb-0.5"
      onContextMenu={handleContextMenu}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-auto">
        <div
          className="flex min-h-0 flex-1 flex-col"
          style={dayGridMinWidth ? { minWidth: dayGridMinWidth } : undefined}
        >
          <DayCalendarColumnHeaders
            calendars={displayedCalendars}
            focusedColumnKey={focusedColumnKey}
            onColumnFocusChange={setFocusedColumnKey}
            pageJumpDigitByCalendarId={pageJumpDigitByCalendarId}
            viewDay={startDate}
          />
          <EventGrid
            allDayEventsLayer={allDayEventsLayer}
            allDayForceExpanded={allDayForceExpanded}
            allDayHiddenCounts={allDayHiddenCounts}
            allDayRowsCount={allDayRowsCount}
            gridRefs={gridRefs}
            highlightedColumnKey={focusedColumnKey}
            isErrorEvents={showEventsLoadError}
            isImportFailed={isImportFailed}
            isImportingEmpty={isImportingEmpty}
            isLoadingEvents={isLoadingEvents}
            onCreateAtGridSlot={createAtGridSlot}
            pointerGestures={{
              eventsById: dayGridEventsById,
              onCreateRange: createAtGridSlot,
              resolveCalendar: resolvePointerCalendar,
            }}
            onRetryEvents={() => void refetch()}
            onRetryImport={() => refresh()}
            timedEventsLayer={timedEventsLayer}
            today={today}
            visibleDates={tintedVisibleDates}
          />
        </div>
      </div>
      {contextMenu}
      <ShiftHintOverlay hints={shiftHints} />
      <EditSequenceMenu getAnchor={getEditSequenceAnchor} />
      <PageJumpHints targets={pageJumpTargets} />
    </section>
  );
}
