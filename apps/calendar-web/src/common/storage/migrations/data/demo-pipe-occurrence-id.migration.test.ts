import { EventIdSchema } from "@core/types/domain-primitives";
import dayjs from "@core/util/date/dayjs";
import { createMockOfflineDataStore } from "@web/__tests__/utils/storage/mock-offline-data-store.util";
import { normalizeLocalEventRecords } from "@web/events/queries/event.query.normalize";
import { deriveCalendarEventViewModel } from "@web/events/queries/event.view-model";
import { expandLocalEventRecords } from "@web/events/recurrence/expandLocalEventRecords";
import { type LocalEventRecord } from "@web/events/types/local-event.record";
import { DEMO_EVENT_IDS, generateDemoData } from "../external/demo-data-seed";
import {
  canonicalDemoOccurrenceIdFromLegacy,
  demoPipeOccurrenceIdMigration,
  isLegacyDemoPipeOccurrenceRecord,
} from "./demo-pipe-occurrence-id.migration";
import { describe, expect, it } from "bun:test";

function createMemoryOfflineDataStore(initial: LocalEventRecord[]) {
  const byId = new Map(initial.map((record) => [record.id, record]));
  const store = createMockOfflineDataStore();
  store.getAllEvents.mockImplementation(async () => [...byId.values()]);
  store.putEvent.mockImplementation(async (record: LocalEventRecord) => {
    byId.set(record.id, record);
  });
  store.deleteEvent.mockImplementation(async (eventId) => {
    byId.delete(eventId);
  });
  return { store, byId };
}

function legacyPipeWeeklySyncOccurrence(
  referenceNow: dayjs.Dayjs,
): LocalEventRecord {
  const { events } = generateDemoData(referenceNow, {
    timeZone: "America/New_York",
  });
  const targetDay = referenceNow.add(7, "day").toYearMonthDayString();
  const canonical = events.find(
    (record) =>
      record.event.content.kind === "details" &&
      record.event.content.title === "Weekly sync" &&
      record.event.recurrence.kind === "occurrence" &&
      record.event.recurrence.seriesId === DEMO_EVENT_IDS.weeklySync &&
      record.event.schedule.kind === "timed" &&
      record.event.schedule.start.startsWith(targetDay),
  );
  if (!canonical) {
    throw new Error("expected canonical weekly sync occurrence in demo seed");
  }
  const legacyId = EventIdSchema.parse(canonical.id.replace("::", "|"));
  return {
    ...canonical,
    id: legacyId,
    event: { ...canonical.event, id: legacyId },
  };
}

describe("demoPipeOccurrenceIdMigration", () => {
  it("rewrites demo pipe occurrence ids to :: and does not touch user events", async () => {
    const referenceNow = dayjs("2026-12-16T12:00:00-05:00");
    const { events } = generateDemoData(referenceNow, {
      timeZone: "America/New_York",
    });
    const legacyOccurrence = legacyPipeWeeklySyncOccurrence(referenceNow);
    const userTimed = events.find(
      (record) =>
        record.event.content.kind === "details" &&
        record.event.content.title === "Dentist",
    );
    if (!userTimed) throw new Error("expected dentist demo row");

    const userPipeId = EventIdSchema.parse(
      "507f1f77bcf86cd799439099|2026-12-23T14:00:00.000Z",
    );
    const fakeUserPipe: LocalEventRecord = {
      ...userTimed,
      id: userPipeId,
      isDemo: false,
      event: {
        ...userTimed.event,
        id: userPipeId,
      },
    };

    const { store, byId } = createMemoryOfflineDataStore([
      ...events.filter((record) => record.id !== legacyOccurrence.id),
      legacyOccurrence,
      fakeUserPipe,
    ]);

    await demoPipeOccurrenceIdMigration.migrate(store);

    expect(byId.has(legacyOccurrence.id)).toBe(false);
    const canonicalId = canonicalDemoOccurrenceIdFromLegacy(
      legacyOccurrence.id,
    );
    expect(canonicalId).toBeTruthy();
    expect(byId.has(canonicalId!)).toBe(true);
    expect(byId.get(fakeUserPipe.id)).toBe(fakeUserPipe);
  });

  it("dedupes weekly sync after rewrite when expansion would double-count", async () => {
    const referenceNow = dayjs("2026-12-16T12:00:00-05:00");
    const { events } = generateDemoData(referenceNow, {
      timeZone: "America/New_York",
    });
    const legacyOccurrence = legacyPipeWeeklySyncOccurrence(referenceNow);
    const { store, byId } = createMemoryOfflineDataStore([
      ...events.filter((record) => record.id !== legacyOccurrence.id),
      legacyOccurrence,
    ]);

    await demoPipeOccurrenceIdMigration.migrate(store);

    const range = {
      start: "2026-12-01T00:00:00-05:00",
      end: "2027-01-01T00:00:00-05:00",
    };
    const expanded = await expandLocalEventRecords([...byId.values()], range);
    const viewModel = deriveCalendarEventViewModel(
      normalizeLocalEventRecords(expanded),
      "civil",
    );
    const onDec23 = viewModel.timedEvents.filter(
      (event) =>
        event.title === "Weekly sync" &&
        String(event.startDate).startsWith("2026-12-23"),
    );
    expect(onDec23).toHaveLength(1);
  });

  it("drops a legacy pipe row when the canonical id already exists", async () => {
    const referenceNow = dayjs("2026-12-16T12:00:00-05:00");
    const { events } = generateDemoData(referenceNow, {
      timeZone: "America/New_York",
    });
    const legacyOccurrence = legacyPipeWeeklySyncOccurrence(referenceNow);
    const canonicalId = canonicalDemoOccurrenceIdFromLegacy(
      legacyOccurrence.id,
    )!;
    const { store, byId } = createMemoryOfflineDataStore([
      ...events,
      legacyOccurrence,
    ]);

    expect(byId.has(canonicalId)).toBe(true);
    expect(byId.has(legacyOccurrence.id)).toBe(true);

    await demoPipeOccurrenceIdMigration.migrate(store);

    expect(byId.has(legacyOccurrence.id)).toBe(false);
    expect(byId.has(canonicalId)).toBe(true);
  });
});

describe("isLegacyDemoPipeOccurrenceRecord", () => {
  it("matches only demo occurrence rows with a pipe separator", () => {
    const referenceNow = dayjs("2026-12-16T12:00:00-05:00");
    const legacy = legacyPipeWeeklySyncOccurrence(referenceNow);
    expect(isLegacyDemoPipeOccurrenceRecord(legacy)).toBe(true);
    expect(isLegacyDemoPipeOccurrenceRecord({ ...legacy, isDemo: false })).toBe(
      false,
    );
  });
});
