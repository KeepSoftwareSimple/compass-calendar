import {
  DateOnlySchema,
  type DateTime,
  DateTimeSchema,
  type EventId,
  EventIdSchema,
  TimeZoneSchema,
} from "@core/types/domain-primitives";
import { type Event } from "@core/types/event.contracts";
import dayjs from "@core/util/date/dayjs";
import {
  composeOccurrenceId,
  decodeOccurrenceId,
} from "@core/util/occurrence-id";
import { remainderMasterId } from "@core/util/series-split";
import { createMockEvent } from "@web/__tests__/utils/factories/event.factory";
import { type NormalizedEventQueryData } from "@web/events/queries/event.query.types";
import { deriveCalendarEventViewModel } from "@web/events/queries/event.view-model";
import {
  projectRecurringDelete,
  projectRecurringEdit,
  projectSeriesMaterialization,
  projectSeriesRulesChange,
  type RecurringEditProjection,
} from "./projectRecurringEdit";
import { describe, expect, test } from "bun:test";

const SERIES_ID = "664e21f9a6b3f0b1c2d3e4f5" as EventId;

const occurrence = (day: number) =>
  createMockEvent({
    content: { kind: "details", title: "Original", description: "" },
    schedule: {
      kind: "timed",
      start: `2026-07-${String(day).padStart(2, "0")}T16:00:00.000Z`,
      end: `2026-07-${String(day).padStart(2, "0")}T17:00:00.000Z`,
      timeZone: "UTC",
    } as never,
    recurrence: { kind: "occurrence", seriesId: SERIES_ID },
  });

const composedOccurrence = (
  seriesId: EventId,
  recurrenceId: string,
  overrides: Partial<Event> = {},
): Event => {
  const base = occurrence(Number(recurrenceId.slice(8, 10)));
  return createMockEvent({
    ...base,
    id: EventIdSchema.parse(
      composeOccurrenceId({ eventId: seriesId, recurrenceId }),
    ),
    recurrence: { kind: "occurrence", seriesId },
    ...overrides,
  });
};

const allDayOccurrence = (day: number) =>
  createMockEvent({
    content: { kind: "details", title: "Original", description: "" },
    schedule: {
      kind: "allDay",
      start: `2026-07-${String(day).padStart(2, "0")}`,
      end: `2026-07-${String(day + 1).padStart(2, "0")}`,
    } as never,
    recurrence: { kind: "occurrence", seriesId: SERIES_ID },
  });

const applyProjection = (
  data: NormalizedEventQueryData,
  projection: RecurringEditProjection,
): NormalizedEventQueryData => {
  const entities = { ...data.entities };
  let ids = data.ids.filter((id) => !projection.removeIds.has(id));
  for (const id of projection.removeIds) delete entities[id as EventId];
  for (const event of projection.upserts) {
    const id = event.id;
    if (!ids.includes(id)) ids = [...ids, id];
    entities[id] = entities[id] ? { ...entities[id], ...event } : event;
  }
  return { ids, entities };
};

const timedSlotCount = (data: NormalizedEventQueryData, startIso: string) =>
  deriveCalendarEventViewModel(data).timedEvents.filter((event) =>
    String(event.startDate).includes(startIso.slice(0, 10)),
  ).length;

const seriesBase = () =>
  createMockEvent({
    id: SERIES_ID,
    content: { kind: "details", title: "Original", description: "" },
    schedule: {
      kind: "timed",
      start: "2026-07-01T16:00:00.000Z",
      end: "2026-07-01T17:00:00.000Z",
      timeZone: "UTC",
    } as never,
    recurrence: { kind: "series", rules: ["RRULE:FREQ=DAILY"] },
  });

describe("projectRecurringEdit", () => {
  test("patches every cached occurrence for all-events edits", () => {
    const events = [occurrence(1), occurrence(2)];
    const edited = {
      ...events[1],
      content: { kind: "details" as const, title: "Updated", description: "" },
    };

    const result = projectRecurringEdit({
      scope: "all",
      edited,
      original: events[1],
      seriesEvents: events,
    });

    expect(
      result.upserts.map(({ id, content }) => ({
        id,
        title: content.kind === "details" ? content.title : null,
      })),
    ).toEqual([
      { id: events[0].id, title: "Updated" },
      { id: events[1].id, title: "Updated" },
    ]);
    // A title-only edit has no time delta, so every occurrence keeps its time.
    expect(
      result.upserts.map((event) =>
        event.schedule.kind === "timed"
          ? dayjs(event.schedule.start).toISOString()
          : null,
      ),
    ).toEqual(
      events.map((event) =>
        event.schedule.kind === "timed"
          ? dayjs(event.schedule.start).toISOString()
          : null,
      ),
    );
  });

  test("shifts every occurrence when an all-events edit moves the time", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    // Drag the second instance two hours later (and lengthen it by 30 min).
    const original = events[1];
    const edited = {
      ...original,
      schedule: {
        kind: "timed" as const,
        start: "2026-07-02T18:00:00.000Z",
        end: "2026-07-02T19:30:00.000Z",
        timeZone: "UTC",
      } as never,
    };

    const result = projectRecurringEdit({
      scope: "all",
      edited,
      original,
      seriesEvents: events,
    });

    // Every instance — including ones before the dragged one — moves by the
    // same delta, so the whole series re-renders at the new time immediately.
    expect(
      result.upserts.map((event) => ({
        id: event.id,
        ...(event.schedule.kind === "timed"
          ? {
              start: event.schedule.start as string,
              end: event.schedule.end as string,
            }
          : {}),
      })),
    ).toEqual([
      {
        id: events[0].id,
        start: "2026-07-01T18:00:00+00:00",
        end: "2026-07-01T19:30:00+00:00",
      },
      {
        id: events[1].id,
        start: "2026-07-02T18:00:00.000Z",
        end: "2026-07-02T19:30:00.000Z",
      },
      {
        id: events[2].id,
        start: "2026-07-03T18:00:00+00:00",
        end: "2026-07-03T19:30:00+00:00",
      },
    ]);
  });

  test("patches and shifts only the cutoff and future occurrences", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const original = events[1];
    const edited = {
      ...original,
      content: {
        kind: "details" as const,
        title: "Following",
        description: "",
      },
      schedule: {
        kind: "timed" as const,
        start: "2026-07-03T18:00:00.000Z",
        end: "2026-07-03T19:30:00.000Z",
        timeZone: "UTC",
      } as never,
    };

    const result = projectRecurringEdit({
      scope: "thisAndFollowing",
      edited,
      original,
      seriesEvents: events,
    });

    expect(
      result.upserts.map((event) => ({
        id: event.id,
        ...(event.schedule.kind === "timed"
          ? {
              start: event.schedule.start as string,
              end: event.schedule.end as string,
            }
          : {}),
      })),
    ).toEqual([
      {
        id: events[1].id,
        start: "2026-07-03T18:00:00.000Z",
        end: "2026-07-03T19:30:00.000Z",
      },
      {
        id: events[2].id,
        start: "2026-07-04T18:00:00+00:00",
        end: "2026-07-04T19:30:00+00:00",
      },
    ]);
  });

  test("collapses an all-events recurrence removal to the edited event", () => {
    const events = [occurrence(1), occurrence(2)];
    const edited = { ...events[1], recurrence: { kind: "single" as const } };

    const result = projectRecurringEdit({
      scope: "all",
      edited,
      original: events[1],
      seriesEvents: events,
    });

    expect([...result.removeIds]).toEqual([events[0].id]);
    expect(result.upserts).toEqual([edited]);
  });

  test("converts every occurrence to all-day for an all-events kind flip", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const original = events[1];
    const edited = {
      ...original,
      schedule: {
        kind: "allDay" as const,
        start: "2026-07-02",
        end: "2026-07-03",
      } as never,
    };

    const result = projectRecurringEdit({
      scope: "all",
      edited,
      original,
      seriesEvents: events,
    });

    expect(
      result.upserts.map((event) => ({
        id: event.id,
        schedule: event.schedule,
      })),
    ).toEqual([
      {
        id: events[0].id,
        schedule: {
          kind: "allDay",
          start: DateOnlySchema.parse("2026-07-01"),
          end: DateOnlySchema.parse("2026-07-02"),
        },
      },
      {
        id: events[1].id,
        schedule: {
          kind: "allDay",
          start: DateOnlySchema.parse("2026-07-02"),
          end: DateOnlySchema.parse("2026-07-03"),
        },
      },
      {
        id: events[2].id,
        schedule: {
          kind: "allDay",
          start: DateOnlySchema.parse("2026-07-03"),
          end: DateOnlySchema.parse("2026-07-04"),
        },
      },
    ]);
  });

  test("converts only the cutoff and future occurrences to all-day", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const original = events[1];
    const edited = {
      ...original,
      schedule: {
        kind: "allDay" as const,
        start: "2026-07-02",
        end: "2026-07-03",
      } as never,
    };

    const result = projectRecurringEdit({
      scope: "thisAndFollowing",
      edited,
      original,
      seriesEvents: events,
    });

    expect(
      result.upserts.map((event) => ({
        id: event.id,
        schedule: event.schedule,
      })),
    ).toEqual([
      {
        id: events[1].id,
        schedule: {
          kind: "allDay",
          start: DateOnlySchema.parse("2026-07-02"),
          end: DateOnlySchema.parse("2026-07-03"),
        },
      },
      {
        id: events[2].id,
        schedule: {
          kind: "allDay",
          start: DateOnlySchema.parse("2026-07-03"),
          end: DateOnlySchema.parse("2026-07-04"),
        },
      },
    ]);
  });

  test("converts every occurrence to timed for an all-events all-day to timed flip", () => {
    const events = [
      allDayOccurrence(1),
      allDayOccurrence(2),
      allDayOccurrence(3),
    ];
    const original = events[1];
    const edited = {
      ...original,
      schedule: {
        kind: "timed" as const,
        start: "2026-07-02T16:00:00.000Z",
        end: "2026-07-02T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
    };

    const result = projectRecurringEdit({
      scope: "all",
      edited,
      original,
      seriesEvents: events,
    });

    expect(
      result.upserts.map((event) => ({
        id: event.id,
        ...(event.schedule.kind === "timed"
          ? {
              start: dayjs(event.schedule.start).toISOString(),
              end: dayjs(event.schedule.end).toISOString(),
              timeZone: event.schedule.timeZone,
            }
          : {}),
      })),
    ).toEqual([
      {
        id: events[0].id,
        start: "2026-07-01T16:00:00.000Z",
        end: "2026-07-01T17:00:00.000Z",
        timeZone: TimeZoneSchema.parse("UTC"),
      },
      {
        id: events[1].id,
        start: "2026-07-02T16:00:00.000Z",
        end: "2026-07-02T17:00:00.000Z",
        timeZone: TimeZoneSchema.parse("UTC"),
      },
      {
        id: events[2].id,
        start: "2026-07-03T16:00:00.000Z",
        end: "2026-07-03T17:00:00.000Z",
        timeZone: TimeZoneSchema.parse("UTC"),
      },
    ]);
  });

  test("preserves wall-clock time when all-day to timed crosses a DST spring-forward", () => {
    // 2026-03-08 is the America/Denver spring-forward (02:00 → 03:00).
    const events = [
      createMockEvent({
        content: { kind: "details", title: "Original", description: "" },
        schedule: {
          kind: "allDay",
          start: "2026-03-07",
          end: "2026-03-08",
        } as never,
        recurrence: { kind: "occurrence", seriesId: SERIES_ID },
      }),
      createMockEvent({
        content: { kind: "details", title: "Original", description: "" },
        schedule: {
          kind: "allDay",
          start: "2026-03-08",
          end: "2026-03-09",
        } as never,
        recurrence: { kind: "occurrence", seriesId: SERIES_ID },
      }),
    ];
    const original = events[0];
    const edited = {
      ...original,
      schedule: {
        kind: "timed" as const,
        start: "2026-03-07T15:00:00-07:00",
        end: "2026-03-07T16:00:00-07:00",
        timeZone: "America/Denver",
      } as never,
    };

    const result = projectRecurringEdit({
      scope: "all",
      edited,
      original,
      seriesEvents: events,
    });

    const starts = result.upserts.map((event) =>
      event.schedule.kind === "timed"
        ? dayjs(event.schedule.start)
            .tz("America/Denver")
            .format("YYYY-MM-DD HH:mm")
        : null,
    );
    expect(starts).toEqual(["2026-03-07 15:00", "2026-03-08 15:00"]);
  });

  test("does not double-shift an already-moved instance on an all-events promote", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const original = events[1];
    // Four days later: still inside a typical Jul 1–8 week window. Shifting
    // again would land on 2026-07-10, which that week query would drop.
    const edited = {
      ...original,
      content: { kind: "details" as const, title: "Moved", description: "" },
      schedule: {
        kind: "timed" as const,
        start: "2026-07-06T16:00:00.000Z",
        end: "2026-07-06T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
    };
    const seriesEvents = [events[0], edited, events[2]];

    const result = projectRecurringEdit({
      scope: "all",
      edited,
      original,
      seriesEvents,
    });

    expect(
      result.upserts.map((event) => ({
        id: event.id,
        ...(event.schedule.kind === "timed"
          ? {
              start: event.schedule.start as string,
              end: event.schedule.end as string,
            }
          : {}),
        title: event.content.kind === "details" ? event.content.title : null,
      })),
    ).toEqual([
      {
        id: events[0].id,
        start: "2026-07-05T16:00:00+00:00",
        end: "2026-07-05T17:00:00+00:00",
        title: "Moved",
      },
      {
        id: events[1].id,
        start: "2026-07-06T16:00:00.000Z",
        end: "2026-07-06T17:00:00.000Z",
        title: "Moved",
      },
      {
        id: events[2].id,
        start: "2026-07-07T16:00:00+00:00",
        end: "2026-07-07T17:00:00+00:00",
        title: "Moved",
      },
    ]);
  });

  test("does not double-shift an already-moved instance on a this-and-following promote", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const original = events[1];
    const edited = {
      ...original,
      schedule: {
        kind: "timed" as const,
        start: "2026-07-06T16:00:00.000Z",
        end: "2026-07-06T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
    };
    const seriesEvents = [events[0], edited, events[2]];

    const result = projectRecurringEdit({
      scope: "thisAndFollowing",
      edited,
      original,
      seriesEvents,
    });

    expect(
      result.upserts.map((event) => ({
        id: event.id,
        ...(event.schedule.kind === "timed"
          ? {
              start: event.schedule.start as string,
              end: event.schedule.end as string,
            }
          : {}),
      })),
    ).toEqual([
      {
        id: events[1].id,
        start: "2026-07-06T16:00:00.000Z",
        end: "2026-07-06T17:00:00.000Z",
      },
      {
        id: events[2].id,
        start: "2026-07-07T16:00:00+00:00",
        end: "2026-07-07T17:00:00+00:00",
      },
    ]);
  });

  test("thisAndFollowing on a remainder series master updates the master row", () => {
    const splitStart = "2026-07-06T16:00:00.000Z";
    const remainderId = `${SERIES_ID}::${splitStart}` as EventId;
    const remainderMaster = createMockEvent({
      id: remainderId,
      schedule: {
        kind: "timed",
        start: "2026-07-06T16:30:00.000Z",
        end: "2026-07-06T17:30:00.000Z",
        timeZone: "UTC",
      } as never,
      recurrence: { kind: "series", rules: ["RRULE:FREQ=DAILY;COUNT=4"] },
    });
    const following = occurrence(7);
    const edited = {
      ...remainderMaster,
      schedule: {
        kind: "timed" as const,
        start: "2026-07-06T16:00:00.000Z",
        end: "2026-07-06T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
    };

    const projection = projectRecurringEdit({
      scope: "thisAndFollowing",
      edited,
      original: remainderMaster,
      seriesEvents: [following],
      seriesMaster: remainderMaster,
    });

    expect(
      projection.upserts.find((event) => event.id === remainderId)?.schedule,
    ).toEqual(edited.schedule);
    expect(
      projection.upserts.find((event) => event.id === following.id)?.schedule,
    ).toMatchObject({
      start: "2026-07-07T15:30:00+00:00",
    });
  });

  test("editing a series' first occurrence keeps the base a series, not a second card", () => {
    // A second this-and-following edit on a just-split series: the remainder
    // base starts on the edited day, so a base that took the occurrence's
    // recurrence pointer rendered as a duplicate of the edited card.
    const base = createMockEvent({
      ...seriesBase(),
      schedule: {
        kind: "allDay",
        start: DateOnlySchema.parse("2026-07-02"),
        end: DateOnlySchema.parse("2026-07-03"),
      },
      recurrence: { kind: "series", rules: ["RRULE:FREQ=YEARLY"] },
    });
    const first = composedOccurrence(SERIES_ID, "2026-07-02T00:00:00.000Z", {
      schedule: base.schedule,
    });
    const edited = {
      ...first,
      content: { kind: "details" as const, title: "Updated", description: "" },
    };

    for (const scope of ["all", "thisAndFollowing"] as const) {
      const projection = projectRecurringEdit({
        scope,
        edited,
        original: first,
        seriesEvents: [first],
        seriesMaster: base,
      });
      const data = applyProjection(
        {
          ids: [base.id, first.id],
          entities: { [base.id]: base, [first.id]: first },
        },
        projection,
      );

      expect(data.entities[SERIES_ID]?.recurrence).toEqual(base.recurrence);
      expect(deriveCalendarEventViewModel(data).allDayEvents).toHaveLength(1);
    }
  });

  test("thisAndFollowing split removes stale occurrence ids before re-upserting", () => {
    const master = seriesBase();
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const original = events[1];
    const edited = {
      ...original,
      content: {
        kind: "details" as const,
        title: "Write & schedule newsletter",
        description: "",
      },
      schedule: {
        kind: "timed" as const,
        start: "2026-07-06T16:00:00.000Z",
        end: "2026-07-06T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
    };

    const projection = projectRecurringEdit({
      scope: "thisAndFollowing",
      edited,
      original,
      seriesEvents: events,
      seriesMaster: master,
    });

    const splitRecurrenceId =
      decodeOccurrenceId(original.id)?.recurrenceId ??
      DateTimeSchema.parse(original.schedule.start as string);
    const remainderMasterEventId = remainderMasterId(
      SERIES_ID,
      splitRecurrenceId as DateTime,
    );
    expect([...projection.removeIds].sort()).toEqual(
      [events[1].id, events[2].id].sort(),
    );
    expect(projection.upserts[0]?.id).toBe(SERIES_ID);
    expect(projection.upserts[1]?.id).toBe(remainderMasterEventId);
    expect(projection.upserts[1]?.recurrence.kind).toBe("series");

    const cache = applyProjection(
      {
        ids: [master.id, ...events.map(({ id }) => id)],
        entities: {
          [master.id]: master,
          ...Object.fromEntries(events.map((event) => [event.id, event])),
        },
      },
      projection,
    );
    expect(cache.ids).not.toContain(events[1]!.id);
    expect(cache.ids).toContain(remainderMasterEventId);
    const splitPointRecurrenceId = DateTimeSchema.parse(
      (edited.schedule as { start: string }).start,
    ) as DateTime;
    expect(cache.ids).toContain(
      EventIdSchema.parse(
        `${remainderMasterEventId}::${splitPointRecurrenceId}`,
      ),
    );
  });

  test("repoints following occurrence ids at the deterministic remainder master", () => {
    const master = seriesBase();
    const start2 = "2026-07-06T16:00:00.000Z";
    const start3 = "2026-07-07T16:00:00.000Z";
    const events = [
      composedOccurrence(SERIES_ID, "2026-07-05T16:00:00.000Z"),
      composedOccurrence(SERIES_ID, start2),
      composedOccurrence(SERIES_ID, start3),
    ];
    const original = events[1]!;
    const edited = {
      ...original,
      content: { kind: "details" as const, title: "Split", description: "" },
    };
    const remainderMasterEventId = remainderMasterId(
      SERIES_ID,
      DateTimeSchema.parse(start2),
    );

    const projection = projectRecurringEdit({
      scope: "thisAndFollowing",
      edited,
      original,
      seriesEvents: events,
      seriesMaster: master,
    });

    const repointedIds = projection.upserts
      .map((event) => event.id)
      .filter(
        (id) => decodeOccurrenceId(id)?.eventId === remainderMasterEventId,
      );
    expect(repointedIds).toContain(
      EventIdSchema.parse(`${remainderMasterEventId}::${start3}`),
    );
    expect(repointedIds).toContain(
      EventIdSchema.parse(`${remainderMasterEventId}::${start2}`),
    );
    const remainderMaster = projection.upserts.find(
      (event) => event.id === remainderMasterEventId,
    );
    expect(remainderMaster?.recurrence.kind).toBe("series");
  });

  test("keeps an already-moved-earlier instance in a this-and-following promote", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const original = events[2];
    const edited = {
      ...original,
      schedule: {
        kind: "timed" as const,
        start: "2026-07-02T16:00:00.000Z",
        end: "2026-07-02T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
    };
    const seriesEvents = [events[0], events[1], edited];

    const result = projectRecurringEdit({
      scope: "thisAndFollowing",
      edited,
      original,
      seriesEvents,
    });

    expect(
      result.upserts.map((event) => ({
        id: event.id,
        ...(event.schedule.kind === "timed"
          ? { start: event.schedule.start as string }
          : {}),
      })),
    ).toEqual([
      {
        id: events[2].id,
        start: "2026-07-02T16:00:00.000Z",
      },
    ]);
  });
});

describe("projectRecurringDelete", () => {
  test("removes every occurrence and the series base for an all-events delete", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const target = events[1];

    const result = projectRecurringDelete({
      scope: "all",
      target,
      seriesId: SERIES_ID,
      seriesEvents: events,
    });

    expect([...result.removeIds].sort()).toEqual(
      [...events.map((event) => event.id), SERIES_ID].sort(),
    );
    expect(result.upserts).toEqual([]);
  });

  test("keeps earlier occurrences and the series base for a this-and-following delete", () => {
    const events = [occurrence(1), occurrence(2), occurrence(3)];
    const target = events[1];

    const result = projectRecurringDelete({
      scope: "thisAndFollowing",
      target,
      seriesId: SERIES_ID,
      seriesEvents: events,
    });

    expect([...result.removeIds].sort()).toEqual(
      [events[1].id, events[2].id].sort(),
    );
    expect(result.removeIds.has(events[0].id)).toBe(false);
    expect(result.removeIds.has(SERIES_ID)).toBe(false);
  });

  test("removes every occurrence when an all-events delete is clicked on the series base", () => {
    const base = seriesBase();
    const events = [occurrence(1), occurrence(2)];

    const result = projectRecurringDelete({
      scope: "all",
      target: base,
      seriesId: SERIES_ID,
      seriesEvents: events,
    });

    expect([...result.removeIds].sort()).toEqual(
      [...events.map((event) => event.id), SERIES_ID].sort(),
    );
  });
});

describe("projectSeriesMaterialization", () => {
  const dailyBase = (rules = ["RRULE:FREQ=DAILY;COUNT=10"]) =>
    createMockEvent({
      id: SERIES_ID,
      content: { kind: "details", title: "Standup", description: "" },
      schedule: {
        kind: "timed",
        start: "2026-07-06T16:00:00.000Z",
        end: "2026-07-06T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
      recurrence: { kind: "series", rules },
    });

  const weekRange = {
    start: "2026-07-05T00:00:00.000Z",
    end: "2026-07-12T00:00:00.000Z",
  };

  test("expands a daily rule into occurrence instances including the first day", async () => {
    const base = dailyBase();

    const result = await projectSeriesMaterialization({
      base,
      ranges: [weekRange],
    });

    expect(result.upserts[0]).toBe(base);
    const instances = result.upserts.slice(1);
    expect(instances.length).toBeGreaterThanOrEqual(6);
    for (const instance of instances) {
      expect(instance.recurrence).toEqual({
        kind: "occurrence",
        seriesId: SERIES_ID,
      });
      expect(instance.id).toContain(`${SERIES_ID}::`);
    }
    const starts = instances.map((instance) =>
      dayjs(instance.schedule.start).toISOString(),
    );
    expect(starts[0]).toBe("2026-07-06T16:00:00.000Z");
    expect(starts[1]).toBe("2026-07-07T16:00:00.000Z");
  });

  test("is deterministic: same input yields the same instance ids", async () => {
    const base = dailyBase();

    const first = await projectSeriesMaterialization({
      base,
      ranges: [weekRange],
    });
    const second = await projectSeriesMaterialization({
      base,
      ranges: [weekRange],
    });

    expect(first.upserts.map(({ id }) => id)).toEqual(
      second.upserts.map(({ id }) => id),
    );
  });

  test("marks stale cached instances for removal", async () => {
    const base = dailyBase(["RRULE:FREQ=WEEKLY;COUNT=4"]);
    const stale = [occurrence(1), occurrence(2)];

    const result = await projectSeriesMaterialization({
      base,
      cachedSeriesEvents: stale,
      ranges: [weekRange],
    });

    expect([...result.removeIds].sort()).toEqual(
      stale.map(({ id }) => id).sort(),
    );
  });

  test("removes the split occurrence id before rematerializing thisAndFollowing", async () => {
    const splitStart = "2026-07-06T16:00:00.000Z";
    const movedStart = "2026-07-08T16:00:00.000Z";
    const splitId = `${SERIES_ID}::${splitStart}` as EventId;
    const original = createMockEvent({
      id: splitId,
      schedule: {
        kind: "timed",
        start: splitStart,
        end: "2026-07-06T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
      recurrence: { kind: "occurrence", seriesId: SERIES_ID },
    });
    const following = occurrence(7);
    const stale = [original, following];
    const edited = createMockEvent({
      id: splitId,
      content: {
        kind: "details",
        title: "Write & schedule newsletter",
        description: "",
      },
      schedule: {
        kind: "timed",
        start: movedStart,
        end: "2026-07-08T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
      recurrence: { kind: "series", rules: ["RRULE:FREQ=DAILY;COUNT=5"] },
    });

    const result = await projectSeriesRulesChange({
      scope: "thisAndFollowing",
      edited,
      original,
      seriesId: SERIES_ID,
      seriesEvents: stale,
      ranges: [weekRange],
    });

    expect(result.removeIds.has(splitId)).toBe(true);
    expect(result.removeIds.has(following.id)).toBe(true);

    const cache = applyProjection(
      {
        ids: stale.map(({ id }) => id),
        entities: Object.fromEntries(stale.map((event) => [event.id, event])),
      },
      result,
    );
    expect(timedSlotCount(cache, movedStart)).toBe(1);
  });

  describe("removing a weekday from the occurrence being edited", () => {
    // Thu Jul 9, Fri Jul 10 and Sat Jul 11 2026, then Mon Jul 13.
    const twoWeeks = {
      start: "2026-07-05T00:00:00.000Z",
      end: "2026-07-19T00:00:00.000Z",
    };
    const weekly = (days: string) => [`RRULE:FREQ=WEEKLY;BYDAY=${days}`];
    const thu = occurrence(9);
    const fri = occurrence(10);
    const sat = occurrence(11);
    const cachedSeries = [thu, fri, sat];
    const cacheOf = (result: RecurringEditProjection) =>
      applyProjection(
        {
          ids: cachedSeries.map(({ id }) => id),
          entities: Object.fromEntries(
            cachedSeries.map((event) => [event.id, event]),
          ),
        },
        result,
      );

    test("keeps the earlier days and drops the removed day right away", async () => {
      const edited = {
        ...sat,
        recurrence: { kind: "series" as const, rules: weekly("MO,TH,FR") },
      };

      const result = await projectSeriesRulesChange({
        scope: "thisAndFollowing",
        edited,
        original: sat,
        seriesId: SERIES_ID,
        seriesEvents: cachedSeries,
        ranges: [twoWeeks],
      });

      expect(result.removeIds.has(thu.id)).toBe(false);
      expect(result.removeIds.has(fri.id)).toBe(false);
      const cache = cacheOf(result);
      expect(timedSlotCount(cache, "2026-07-09")).toBe(1);
      expect(timedSlotCount(cache, "2026-07-10")).toBe(1);
      expect(timedSlotCount(cache, "2026-07-11")).toBe(0);
      expect(timedSlotCount(cache, "2026-07-13")).toBe(1);
      expect(timedSlotCount(cache, "2026-07-18")).toBe(0);
    });

    test("keeps the edited day when the edit also moves its start", async () => {
      const movedStart = "2026-07-11T18:00:00.000Z";
      const edited = {
        ...sat,
        schedule: {
          ...sat.schedule,
          start: movedStart,
          end: "2026-07-11T19:00:00.000Z",
        } as Event["schedule"],
        recurrence: { kind: "series" as const, rules: weekly("MO,TH,FR") },
      };

      const result = await projectSeriesRulesChange({
        scope: "thisAndFollowing",
        edited,
        original: sat,
        seriesId: SERIES_ID,
        seriesEvents: cachedSeries,
        ranges: [twoWeeks],
      });

      expect(timedSlotCount(cacheOf(result), "2026-07-11")).toBe(1);
    });
  });

  test("returns only the base when there are no ranges", async () => {
    const base = dailyBase();

    const result = await projectSeriesMaterialization({ base, ranges: [] });

    expect(result.upserts).toEqual([base]);
  });

  test("skips excluded occurrence starts", async () => {
    const base = dailyBase();

    const withoutExdates = await projectSeriesMaterialization({
      base,
      ranges: [weekRange],
    });
    const excludedStart = withoutExdates.upserts[2]!.schedule.start;

    const result = await projectSeriesMaterialization({
      base,
      ranges: [weekRange],
      exdates: [excludedStart],
    });

    expect(result.upserts).toHaveLength(withoutExdates.upserts.length - 1);
    expect(
      result.upserts.some((event) => event.schedule.start === excludedStart),
    ).toBe(false);
  });

  test("keeps allDay schedules date-only", async () => {
    const base = createMockEvent({
      id: SERIES_ID,
      schedule: {
        kind: "allDay",
        start: "2026-07-06",
        end: "2026-07-07",
      } as never,
      recurrence: { kind: "series", rules: ["RRULE:FREQ=DAILY;COUNT=5"] },
    });

    const result = await projectSeriesMaterialization({
      base,
      ranges: [
        { start: "2026-07-05T00:00:00.000Z", end: "2026-07-12T00:00:00.000Z" },
      ],
    });

    const instances = result.upserts.slice(1);
    expect(instances.length).toBeGreaterThan(1);
    for (const instance of instances) {
      expect(instance.schedule.kind).toBe("allDay");
      expect(instance.schedule.start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(instance.schedule.end).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test("flattens instance ids when the base id is already a composite occurrence id", async () => {
    // Simulates a "thisAndFollowing" rebase: the remainder series' optimistic
    // id reuses the clicked instance's own composite id (SERIES_ID::start).
    // A prior implementation composed new instance ids by nesting a second
    // "::" onto that id — unparseable both client- and server-side, and (once
    // the server codec is unified) exactly the shape resolveCommandTarget now
    // rejects rather than silently escalating scope. Every produced id must
    // decode as flat: eventId=SERIES_ID (never the nested prefix).
    const alreadyComposite =
      `${SERIES_ID}::2026-07-06T16:00:00.000Z` as EventId;
    const base = createMockEvent({
      id: alreadyComposite,
      content: { kind: "details", title: "Standup", description: "" },
      schedule: {
        kind: "timed",
        start: "2026-07-06T16:00:00.000Z",
        end: "2026-07-06T17:00:00.000Z",
        timeZone: "UTC",
      } as never,
      recurrence: { kind: "series", rules: ["RRULE:FREQ=DAILY;COUNT=5"] },
    });

    const result = await projectSeriesMaterialization({
      base,
      ranges: [
        { start: "2026-07-05T00:00:00.000Z", end: "2026-07-12T00:00:00.000Z" },
      ],
    });

    const instances = result.upserts.slice(1);
    expect(instances.length).toBeGreaterThan(0);
    for (const instance of instances) {
      const separatorCount = instance.id.split("::").length - 1;
      expect(separatorCount).toBe(1);
      expect(instance.id).toStartWith(`${SERIES_ID}::`);
    }
  });
});
