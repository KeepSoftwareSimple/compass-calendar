import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { queryClient } from "@web/api/query-client";
import { type GridEvent } from "@web/common/types/web.event.types";
import { useHiddenEventIds } from "@web/events/hidden/hidden-events.query";
import { deriveOverlappingEventQueryData } from "@web/events/queries/event.query.cache";
import {
  prefetchRangeEvents,
  weekEventsQueryOptions,
} from "@web/events/queries/event.query.options";
import { useCalendarEventViewModel } from "@web/events/queries/useCalendarEventViewModel";
import { useEventListCalendarIds } from "@web/events/queries/useEventListCalendarIds";
import {
  useRemoteEventsAwaitingSignIn,
  useRemoteEventsEnabled,
} from "@web/events/queries/useRemoteEventsEnabled";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { getEventRepositorySource } from "@web/events/repositories/event.repository.util";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import {
  monthOccurrences,
  withEditedEvent,
} from "@web/views/Month/month-occurrences";
import { monthQueryRange, monthWindow } from "@web/views/Month/month-window";

type MonthWindow = ReturnType<typeof monthWindow>;

// Reuse the Week range key and policy, not a separate cache namespace:
// invalidation, optimistic updates, and overlap placeholders already operate
// over this family and its explicit date bounds.
export function prefetchMonthEvents(
  dateString: string,
  authenticated: boolean,
) {
  const source = getEventRepositorySource(authenticated);
  const range = monthQueryRange(
    monthWindow(dateString),
    getEffectiveTimeZone(),
  );
  prefetchRangeEvents(queryClient, source, authenticated, (calendarIds) =>
    weekEventsQueryOptions({ ...range, source, calendarIds }),
  );
}

export function useMonthEvents(
  window: MonthWindow,
  timeZone: string,
  edited?: GridEvent | null,
) {
  const client = useQueryClient();
  const source = useEventRepositorySource();
  const calendarIds = useEventListCalendarIds();
  const enabled = useRemoteEventsEnabled(source);
  const awaitingSignIn = useRemoteEventsAwaitingSignIn(source);
  const range = useMemo(
    () => monthQueryRange(window, timeZone),
    [window, timeZone],
  );
  const query = useQuery({
    ...weekEventsQueryOptions({ ...range, source, calendarIds }),
    enabled,
    placeholderData: () =>
      deriveOverlappingEventQueryData(client, { ...range, source }),
  });
  const model = useCalendarEventViewModel(query.data, "civil");
  const hiddenIds = useHiddenEventIds();
  const events = useMemo(
    () => [...model.allDayEvents, ...model.timedEvents],
    [model.allDayEvents, model.timedEvents],
  );
  const occurrences = useMemo(
    () => monthOccurrences(window.weeks.flat(), events, timeZone, hiddenIds),
    [window, timeZone, events, hiddenIds],
  );
  // The grid draws an event being edited (in the form or by date keys) where
  // the edit puts it. Keyboard and agenda logic keep the saved occurrences
  // until the edit is saved.
  const gridOccurrences = useMemo(
    () =>
      edited
        ? monthOccurrences(
            window.weeks.flat(),
            withEditedEvent(events, edited),
            timeZone,
            hiddenIds,
          )
        : occurrences,
    [edited, window, timeZone, events, hiddenIds, occurrences],
  );
  return { ...query, occurrences, gridOccurrences, awaitingSignIn };
}
