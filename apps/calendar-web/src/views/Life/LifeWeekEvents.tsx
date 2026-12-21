import { useQuery } from "@tanstack/react-query";
import dayjs from "@core/util/date/dayjs";
import { useCalendarsQuery } from "@web/calendars/calendar.query";
import { EventTitleText } from "@web/events/EventTitleText";
import { readEventHistoryWeek } from "@web/events/event.api";
import { isEventIdHidden } from "@web/events/hidden/hidden-event-id";
import { useHiddenEventIds } from "@web/events/hidden/hidden-events.query";
import { eventQueryKeys } from "@web/events/queries/event.query.keys";
import { BUSY_EVENT_TITLE } from "@web/events/queries/event.view-model";
import { useCalendarEventViewModel } from "@web/events/queries/useCalendarEventViewModel";
import { useRemoteEventsEnabled } from "@web/events/queries/useRemoteEventsEnabled";
import { useWeekEventsQuery } from "@web/events/queries/useWeekEventsQuery";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { useEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { weekEventsQueryWindow } from "@web/views/Week/util/week-window.util";

export function LifeWeekEvents({
  date,
  historical: archive = false,
}: {
  date: string;
  historical?: boolean;
}) {
  const zone = useEffectiveTimeZone();
  const range = weekEventsQueryWindow(dayjs.tz(date, zone));
  const source = useEventRepositorySource();
  const historical = archive && source === "remote";
  const week = useWeekEventsQuery(range, !historical);
  const enabled = useRemoteEventsEnabled(source);
  const calendars = useCalendarsQuery();
  const calendarIds = (calendars.data ?? [])
    .filter(
      (calendar) =>
        calendar.isActive &&
        calendar.isVisible &&
        calendar.capabilities.canReadDetails,
    )
    .map((calendar) => calendar.id)
    .sort();
  const history = useQuery({
    queryKey: eventQueryKeys.historyWeek({ date, zone, calendarIds }),
    queryFn: ({ signal }) =>
      readEventHistoryWeek({ date, timeZone: zone, calendarIds }, signal),
    enabled: historical && enabled,
    staleTime: 60_000,
  });
  const query = historical ? history : week;
  const view = useCalendarEventViewModel(week.data);
  const hidden = useHiddenEventIds();
  if (week.isAwaitingSignIn) return <p>Sign in to see your calendar events.</p>;
  if (query.isError || (historical && calendars.isError))
    return (
      <p>
        Couldn’t load this week.{" "}
        <button
          type="button"
          className="rounded-sm underline focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() =>
            void (historical && calendars.isError ? calendars : query).refetch()
          }
        >
          Retry
        </button>
      </p>
    );
  const events = historical
    ? (history.data?.events ?? [])
    : view.events
        .filter(
          ({ id, recurrence }) =>
            recurrence.kind !== "series" && !view.demoEventIds?.includes(id),
        )
        .map(({ id, content, schedule }) => ({
          id,
          title: content.kind === "details" ? content.title : null,
          schedule,
        }));
  const days = new Map<
    string,
    { id: string; title: string; time: string; order: number }[]
  >();
  const dayLabel = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: zone,
  });
  const clock = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: zone,
  });
  const seenIds = new Set<string>();
  const seenEvents = new Set<string>();
  for (const event of events) {
    if (seenIds.has(event.id) || isEventIdHidden(event.id, hidden)) continue;
    seenIds.add(event.id);
    const { kind, start: startValue, end } = event.schedule;
    const allDay = kind === "allDay";
    const start = allDay
      ? dayjs.tz(startValue, zone)
      : dayjs(startValue).tz(zone);
    const title = event.title?.trim().replace(/\s+/g, " ");
    if (title) {
      // Old imports can have different IDs for the same visible event.
      const signature = JSON.stringify([
        title,
        kind,
        allDay ? startValue : start.valueOf(),
        allDay ? end : Date.parse(end),
      ]);
      if (seenEvents.has(signature)) continue;
      seenEvents.add(signature);
    }
    const day = start.format("YYYY-MM-DD");
    const key = day < date ? date : day;
    const row = {
      id: event.id,
      title: event.title === null ? BUSY_EVENT_TITLE : event.title,
      time: allDay
        ? "All day"
        : day < date
          ? "Ongoing"
          : clock.format(start.toDate()),
      order: allDay ? -Infinity : start.valueOf(),
    };
    const rows = days.get(key);
    if (rows) rows.push(row);
    else days.set(key, [row]);
  }

  const incomplete = historical && history.data?.historyComplete === false;
  if (days.size === 0) {
    if (query.isPending || query.isPlaceholderData) {
      return (
        <div role="status" aria-label="Loading events">
          <span className="sr-only">Loading events</span>
          <div aria-hidden="true" className="space-y-2 py-1">
            <div className="h-2.5 w-20 rounded bg-text/10" />
            {["w-2/3", "w-1/2", "w-3/4"].map((width) => (
              <div
                key={width}
                className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-2"
              >
                <div className="h-2.5 w-8 rounded bg-text/10" />
                <div className={`h-2.5 rounded bg-text/10 ${width}`} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <p className="text-text-muted">
        {incomplete
          ? "Calendar history is unavailable for this week."
          : "No events this week."}
      </p>
    );
  }

  return (
    <>
      {incomplete && (
        <p className="mb-2 text-text-muted">
          Some calendar history may be missing.
        </p>
      )}
      <ul aria-label="Events this week" className="divide-y divide-border">
        {[...days]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([day, rows]) => (
            <li key={day} className="py-2.5 first:pt-0 last:pb-0">
              <p className="mb-1.5 font-semibold text-text-muted text-xs">
                {dayLabel.format(dayjs.tz(day, zone).toDate())}
              </p>
              <ul className="space-y-1.5">
                {rows
                  .sort((a, b) => a.order - b.order)
                  .map((event) => (
                    <li
                      key={event.id}
                      className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-2 text-sm"
                    >
                      <span className="text-text-muted tabular-nums">
                        {event.time}
                      </span>
                      <span className="break-words text-text">
                        <EventTitleText title={event.title} />
                      </span>
                    </li>
                  ))}
              </ul>
            </li>
          ))}
      </ul>
    </>
  );
}
