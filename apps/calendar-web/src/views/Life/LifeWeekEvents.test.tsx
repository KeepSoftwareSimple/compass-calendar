import { EventIdSchema } from "@core/types/domain-primitives";
import { type Event, EventScheduleSchema } from "@core/types/event.contracts";
import { cleanup, render, screen } from "@web/__tests__/__mocks__/mock.render";
import {
  seedEventQueries,
  toNormalizedEventQueryData,
} from "@web/__tests__/utils/event-query-test-data";
import { createMockEvent } from "@web/__tests__/utils/factories/event.factory";
import { seedHiddenEventIds } from "@web/__tests__/utils/hidden-events-test-data";
import { createCompassQueryClient } from "@web/api/query-client";
import { eventQueryKeys } from "@web/events/queries/event.query.keys";
import { refreshEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { LifeWeekEvents } from "./LifeWeekEvents";
import { afterEach, describe, expect, it } from "bun:test";
import "@testing-library/jest-dom";

const VISIBLE_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";
const HIDDEN_ID = "bbbbbbbbbbbbbbbbbbbbbbbb";
/** The Sunday the life grid hands the preview as its week anchor. */
const WEEK_START = "2026-05-17";

const timedEvent = (id: string, title: string, day: string): Event =>
  createMockEvent({
    id: EventIdSchema.parse(id),
    content: { kind: "details", title, description: "" },
    schedule: EventScheduleSchema.parse({
      kind: "timed",
      start: `${day}T17:00:00.000Z`,
      end: `${day}T18:00:00.000Z`,
      timeZone: "UTC",
    }),
  });

afterEach(() => {
  cleanup();
  refreshEventRepositorySource(false);
});

describe("LifeWeekEvents", () => {
  it("shows a loading status while waiting for the first events", () => {
    render(<LifeWeekEvents date={WEEK_START} />);

    expect(
      screen.getByRole("status", { name: "Loading events" }),
    ).toBeInTheDocument();
  });

  it("shows events from an overlapping cached week while fetching", () => {
    const queryClient = createCompassQueryClient();
    queryClient.setQueryData(
      eventQueryKeys.week({
        source: "local",
        start: "2026-05-18T00:00:00Z",
        end: "2026-05-25T00:00:00Z",
      }),
      toNormalizedEventQueryData([
        timedEvent(VISIBLE_ID, "Dinner with Jo", "2026-05-19"),
        timedEvent(HIDDEN_ID, "Outside the selected week", "2026-05-24"),
      ]),
    );
    render(<LifeWeekEvents date={WEEK_START} />, { queryClient });

    expect(screen.getByText("Dinner with Jo")).toBeInTheDocument();
    expect(screen.queryByText("Outside the selected week")).toBeNull();
  });

  it("lists the week's events", () => {
    render(<LifeWeekEvents date={WEEK_START} />, {
      events: [timedEvent(VISIBLE_ID, "Dinner with Jo", "2026-05-19")],
    });

    expect(
      screen.getByRole("list", { name: "Events this week" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Dinner with Jo")).toBeInTheDocument();
  });

  it("leaves out an event the user hid", () => {
    const queryClient = createCompassQueryClient();
    seedHiddenEventIds(queryClient, [HIDDEN_ID]);

    render(<LifeWeekEvents date={WEEK_START} />, {
      events: [
        timedEvent(VISIBLE_ID, "Dinner with Jo", "2026-05-19"),
        timedEvent(HIDDEN_ID, "Flight to Chicago", "2026-05-20"),
      ],
      queryClient,
    });

    expect(screen.getByText("Dinner with Jo")).toBeInTheDocument();
    expect(screen.queryByText("Flight to Chicago")).toBeNull();
  });

  it("lists all recorded events from an older synced week", () => {
    refreshEventRepositorySource(true);
    const queryClient = createCompassQueryClient();
    const date = "2020-01-05";
    const events = Array.from({ length: 5 }, (_, index) => {
      const event = timedEvent(
        String(index).repeat(24),
        `Archived event ${index}`,
        date,
      );
      return {
        id: event.id,
        title: `Archived event ${index}`,
        schedule: event.schedule,
      };
    });
    queryClient.setQueryData(
      eventQueryKeys.historyWeek({
        date,
        zone: getEffectiveTimeZone(),
        calendarIds: [],
      }),
      { events, historyComplete: false },
    );
    seedHiddenEventIds(queryClient, [], "remote");
    render(<LifeWeekEvents date={date} historical />, { queryClient });

    expect(screen.getByText("Archived event 4")).toBeInTheDocument();
    expect(
      screen.getByText("Some calendar history may be missing."),
    ).toBeInTheDocument();
  });

  it("distinguishes missing history from an empty week", () => {
    refreshEventRepositorySource(true);
    const queryClient = createCompassQueryClient();
    const date = "2020-01-05";
    queryClient.setQueryData(
      eventQueryKeys.historyWeek({
        date,
        zone: getEffectiveTimeZone(),
        calendarIds: [],
      }),
      { events: [], historyComplete: false },
    );
    render(<LifeWeekEvents date={date} historical />, { queryClient });

    expect(
      screen.getByText("Calendar history is unavailable for this week."),
    ).toBeInTheDocument();
  });

  it("collapses identical archived copies and keeps the same title at other times", () => {
    refreshEventRepositorySource(true);
    const queryClient = createCompassQueryClient();
    seedHiddenEventIds(queryClient, [], "remote");
    const date = "2020-01-05";
    const { schedule } = timedEvent(VISIBLE_ID, "Dinner", date);
    queryClient.setQueryData(
      eventQueryKeys.historyWeek({
        date,
        zone: getEffectiveTimeZone(),
        calendarIds: [],
      }),
      {
        historyComplete: true,
        events: [
          { id: VISIBLE_ID, title: "Dinner", schedule },
          {
            id: HIDDEN_ID,
            title: "Dinner",
            schedule: {
              ...schedule,
              start: "2020-01-05T10:00:00-07:00",
              end: "2020-01-05T11:00:00-07:00",
            },
          },
          {
            id: "cccccccccccccccccccccccc",
            title: "Dinner",
            schedule: timedEvent(VISIBLE_ID, "Dinner", "2020-01-06").schedule,
          },
        ],
      },
    );
    render(<LifeWeekEvents date={date} historical />, { queryClient });
    expect(screen.getAllByText("Dinner")).toHaveLength(2);
  });

  it("says an empty local week has no events", () => {
    const queryClient = createCompassQueryClient();
    seedEventQueries(queryClient, []);

    render(<LifeWeekEvents date="2020-01-05" />, { queryClient });

    expect(screen.getByText("No events this week.")).toBeInTheDocument();
  });
});
