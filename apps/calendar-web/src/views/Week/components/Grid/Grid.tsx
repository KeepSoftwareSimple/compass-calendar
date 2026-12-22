import { type FC, useMemo } from "react";
import { type Dayjs } from "@core/util/date/dayjs";
import { shouldShowContextualLoadError } from "@web/api/util/api.util";
import { useConnectGoogle } from "@web/auth/providers/useConnectProvider";
import { useCalendarsQuery } from "@web/calendars/calendar.query";
import { useDefaultTargetCalendar } from "@web/calendars/useDefaultTargetCalendar";
import { type GridEvent } from "@web/common/types/web.event.types";
import { useHiddenEventIds } from "@web/events/hidden/hidden-events.query";
import { useWeekEventViewModel } from "@web/events/queries/useWeekEventsQuery";
import { selectGridDraft, useDraftStore } from "@web/events/stores/draft.store";
import { EventGrid, isEventGridLoading } from "@web/grid/components/EventGrid";
import { eventGridFirstImportFlags } from "@web/grid/event-grid-import-overlay";
import { useGridPointerDraft } from "@web/grid/hooks/useGridPointerDraft";
import { positionAllDayDraftEvent } from "@web/grid/layout/all-day-draft.position";
import { withAllDayColumnTints } from "@web/grid/utils/allDayColumnTint.util";
import { isAllDayEventOnDay } from "@web/grid/utils/allDayEventOnDay.util";
import {
  allDayHiddenCountsByColumn,
  allDayLaneCountFromEvents,
  isAllDayLaneFolded,
} from "@web/grid/utils/allDayRowHeight.util";
import { AllDayEvents } from "@web/views/Week/components/Grid/AllDayRow/AllDayEvents";
import { MainGridTimedEventsLayer } from "@web/views/Week/components/Grid/MainGrid/MainGridTimedEventsLayer";
import {
  type Measurements_Grid,
  type Refs_Grid,
} from "@web/views/Week/hooks/grid/useGridLayout";
import { useWeekVisibleDates } from "@web/views/Week/hooks/grid/useWeekVisibleDates";
import { type WeekProps } from "@web/views/Week/hooks/useWeek";

interface Props {
  gridRefs: Refs_Grid;
  measurements: Measurements_Grid;
  today: Dayjs;
  weekProps: WeekProps;
}

export const Grid: FC<Props> = ({
  gridRefs,
  measurements,
  today,
  weekProps,
}) => {
  // Subscribes to the same cache entry the event layers read, so this reports
  // their load (and the all-day row count) without issuing a second fetch.
  const {
    allDayEvents,
    timedEvents,
    error: eventsError,
    isAwaitingSignIn,
    isPending,
    isFetching,
    isError: isErrorEvents,
    isSuccess,
    data,
    refetch,
  } = useWeekEventViewModel({
    startOfView: weekProps.query.startOfView,
    endOfView: weekProps.query.endOfView,
  });
  const { connection, refresh, state: googleState } = useConnectGoogle();
  // Session expiry already opens the login modal — don't also show
  // "Couldn't load events" / Retry for the same failure.
  const showEventsLoadError = shouldShowContextualLoadError(
    isErrorEvents,
    eventsError,
    data !== undefined,
  );
  const isLoadingEvents = isEventGridLoading(
    isPending,
    showEventsLoadError,
    isFetching,
    isAwaitingSignIn,
  );
  const { isImportingEmpty, isImportFailed } = eventGridFirstImportFlags({
    connection,
    googleState,
    hasVisibleEvents: (data?.ids?.length ?? 0) > 0,
    queryReady: isSuccess,
  });

  const calendars = useCalendarsQuery();
  const defaultCalendar = useDefaultTargetCalendar(calendars.data ?? []);
  const createAtGridSlot = useGridPointerDraft(
    defaultCalendar?.id ?? null,
    calendars.isPending,
  );
  const eventsById = useMemo(() => {
    const map = new Map<string, GridEvent>();
    for (const event of [...allDayEvents, ...timedEvents]) {
      if (event._id) map.set(event._id, event);
    }
    return map;
  }, [allDayEvents, timedEvents]);
  const gridDraft = useDraftStore(selectGridDraft);
  const hiddenEventIds = useHiddenEventIds();
  // Include the live all-day draft so create/edit chips tint columns before save.
  const { events: allDayEventsForTint, activeDraftEvent: allDayDraftEvent } =
    useMemo(
      () =>
        positionAllDayDraftEvent({
          draft: gridDraft,
          events: allDayEvents,
          hiddenEventIds,
        }),
      [allDayEvents, gridDraft, hiddenEventIds],
    );
  const allDayRowsCount = useMemo(
    () => allDayLaneCountFromEvents(allDayEventsForTint),
    [allDayEventsForTint],
  );

  const weekDays = weekProps.component.weekDays;
  const visibleDates = useWeekVisibleDates(weekDays);
  const allDayHiddenCounts = useMemo(
    () =>
      allDayHiddenCountsByColumn(
        visibleDates.length,
        allDayEventsForTint,
        (event) =>
          visibleDates.flatMap(({ date }, index) =>
            isAllDayEventOnDay(event, date) ? [index] : [],
          ),
      ),
    [allDayEventsForTint, visibleDates],
  );
  const tintedVisibleDates = useMemo(
    () => withAllDayColumnTints(visibleDates, allDayEventsForTint, "date"),
    [allDayEventsForTint, visibleDates],
  );

  return (
    <EventGrid
      allDayEventsLayer={
        <AllDayEvents
          measurements={measurements}
          queryEndOfView={weekProps.query.endOfView}
          queryStartOfView={weekProps.query.startOfView}
          weekDays={weekDays}
        />
      }
      allDayForceExpanded={isAllDayLaneFolded(allDayDraftEvent)}
      allDayHiddenCounts={allDayHiddenCounts}
      allDayRowsCount={allDayRowsCount}
      gridRefs={gridRefs}
      isErrorEvents={showEventsLoadError}
      isImportFailed={isImportFailed}
      isImportingEmpty={isImportingEmpty}
      isLoadingEvents={isLoadingEvents}
      onCreateAtGridSlot={createAtGridSlot}
      pointerGestures={{
        eventsById,
        onCreateRange: createAtGridSlot,
        paging: {
          windowKey: weekProps.component.startOfView.format("YYYY-MM-DD"),
          page: (direction) =>
            direction === 1
              ? weekProps.util.incrementWeek("drag-to-edge")
              : weekProps.util.decrementWeek("drag-to-edge"),
        },
      }}
      onRetryEvents={() => void refetch()}
      onRetryImport={() => refresh()}
      timedEventsLayer={
        <MainGridTimedEventsLayer
          measurements={measurements}
          visibleDates={visibleDates}
          weekProps={weekProps}
        />
      }
      today={today}
      visibleDates={tintedVisibleDates}
    />
  );
};
