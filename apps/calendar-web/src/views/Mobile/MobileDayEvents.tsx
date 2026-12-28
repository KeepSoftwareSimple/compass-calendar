import { CaretLeftIcon } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import { useMemo, useState } from "react";
import dayjs from "@core/util/date/dayjs";
import { useHiddenEventIds } from "@web/events/hidden/hidden-events.query";
import { useDayEventViewModel } from "@web/events/queries/useDayEventsQuery";
import { filterEventsVisibleOnGrid } from "@web/events/visibility/filter-events-visible-on-grid";
import { useEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { inEffectiveTimeZone } from "@web/timezone/in-time-zone";
import { dayEventQueryRange } from "@web/views/Day/util/day-window.util";

export const MOBILE_DAY_EMPTY = "Nothing on your calendar this day.";

const NAV_BUTTON_CLASS =
  "c-focus-ring flex size-11 items-center justify-center rounded text-text hover:bg-surface-overlay";

/**
 * A phone's read-only day: the day's all-day events, then its timed events
 * in order, with buttons to move a day at a time. It reads the same day
 * query as the desktop Day view, so events come from the connected
 * calendars when signed in and from this browser otherwise.
 */
export function MobileDayEvents() {
  const timeZone = useEffectiveTimeZone();
  const today = useMemo(() => dayjs().tz(timeZone).startOf("day"), [timeZone]);
  const [offset, setOffset] = useState(0);
  const day = useMemo(() => today.add(offset, "day"), [today, offset]);
  const { startDate, endDate } = useMemo(() => dayEventQueryRange(day), [day]);
  const { allDayEvents, timedEvents, isLoading } = useDayEventViewModel({
    startDate,
    endDate,
  });
  const hiddenEventIds = useHiddenEventIds();

  const allDay = useMemo(
    () => filterEventsVisibleOnGrid(allDayEvents, hiddenEventIds),
    [allDayEvents, hiddenEventIds],
  );
  const timed = useMemo(
    () =>
      filterEventsVisibleOnGrid(timedEvents, hiddenEventIds).sort(
        (a, b) => dayjs(a.startDate).valueOf() - dayjs(b.startDate).valueOf(),
      ),
    [timedEvents, hiddenEventIds],
  );

  const isToday = offset === 0;
  const isEmpty = allDay.length === 0 && timed.length === 0;

  return (
    <section aria-label="Your day" className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <button
          aria-label="Previous day"
          className={NAV_BUTTON_CLASS}
          onClick={() => setOffset((value) => value - 1)}
          type="button"
        >
          <CaretLeftIcon aria-hidden="true" size={20} />
        </button>
        <h2 className="min-w-0 flex-1 text-center font-medium text-lg text-text">
          {isToday ? `Today, ${day.format("MMM D")}` : day.format("ddd, MMM D")}
        </h2>
        <button
          aria-label="Next day"
          className={NAV_BUTTON_CLASS}
          onClick={() => setOffset((value) => value + 1)}
          type="button"
        >
          <CaretRightIcon aria-hidden="true" size={20} />
        </button>
      </div>
      {isToday ? null : (
        <button
          className="c-focus-ring min-h-11 self-center rounded px-3 text-sm text-text-muted underline hover:text-text"
          onClick={() => setOffset(0)}
          type="button"
        >
          Back to today
        </button>
      )}

      {allDay.length > 0 ? (
        <ul aria-label="All day" className="flex flex-col gap-1">
          {allDay.map((event) => (
            <li
              className="truncate rounded bg-surface-overlay px-3 py-2 text-sm text-text"
              key={event._id}
            >
              {event.title || "(No title)"}
            </li>
          ))}
        </ul>
      ) : null}

      {timed.length > 0 ? (
        <ul aria-label="Events" className="flex flex-col gap-2">
          {timed.map((event) => (
            <li
              className="flex flex-col rounded border border-border bg-surface px-3 py-2"
              key={event._id}
            >
              <span className="truncate font-medium text-base text-text">
                {event.title || "(No title)"}
              </span>
              <span className="text-sm text-text-muted">
                {inEffectiveTimeZone(event.startDate, timeZone).format(
                  "h:mm A",
                )}{" "}
                to{" "}
                {inEffectiveTimeZone(event.endDate, timeZone).format("h:mm A")}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {isEmpty ? (
        <p className="py-6 text-center text-sm text-text-muted">
          {isLoading ? "Loading your events…" : MOBILE_DAY_EMPTY}
        </p>
      ) : null}
    </section>
  );
}
