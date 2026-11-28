import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { type Dayjs } from "@core/util/date/dayjs";
import { toUTCOffset } from "@web/common/utils/datetime/web.date.util";
import { assignEventsToRow } from "@web/common/utils/grid/assign.row";
import { useHiddenEventIds } from "@web/events/hidden/hidden-events.query";
import { deriveOverlappingEventQueryData } from "@web/events/queries/event.query.cache";
import { weekEventsViewQueryOptions } from "@web/events/queries/event.query.options";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { useCalendarEventViewModel } from "./useCalendarEventViewModel";
import { useEventListCalendarIds } from "./useEventListCalendarIds";
import {
  useRemoteEventsAwaitingSignIn,
  useRemoteEventsEnabled,
} from "./useRemoteEventsEnabled";

type WeekEventsQueryArgs = {
  startOfView: Dayjs;
  endOfView: Dayjs;
};

/**
 * Primary week-events read hook. TanStack Query owns the normalized result;
 * consumers derive render data through {@link useWeekEventViewModel}.
 * Load failures are shown contextually (e.g. EventGrid) — no global toast.
 */
export function useWeekEventsQuery(
  { startOfView, endOfView }: WeekEventsQueryArgs,
  read = true,
) {
  const queryClient = useQueryClient();
  const source = useEventRepositorySource();
  const calendarIds = useEventListCalendarIds();
  const enabled = useRemoteEventsEnabled(source);
  const isAwaitingSignIn = useRemoteEventsAwaitingSignIn(source);
  const query = useQuery({
    ...weekEventsViewQueryOptions({
      startOfView,
      endOfView,
      source,
      calendarIds,
    }),
    enabled: enabled && read,
    placeholderData: () =>
      deriveOverlappingEventQueryData(queryClient, {
        source,
        startDate: toUTCOffset(startOfView),
        endDate: toUTCOffset(endOfView),
      }),
  });
  return { ...query, calendarIds, isAwaitingSignIn };
}

export function useWeekEventViewModel(args: WeekEventsQueryArgs) {
  const query = useWeekEventsQuery(args);
  const viewModel = useCalendarEventViewModel(query.data);
  // Hidden events are slim strips: re-pack so same-day strips share a lane.
  const hiddenEventIds = useHiddenEventIds();
  const allDayEvents = useMemo(
    () =>
      hiddenEventIds.size === 0
        ? viewModel.allDayEvents
        : assignEventsToRow(viewModel.allDayEvents, hiddenEventIds)
            .allDayEvents,
    [hiddenEventIds, viewModel.allDayEvents],
  );
  return { ...query, ...viewModel, allDayEvents };
}
