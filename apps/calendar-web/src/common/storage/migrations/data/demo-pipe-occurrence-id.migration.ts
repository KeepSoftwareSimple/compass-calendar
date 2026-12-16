import { type EventId, EventIdSchema } from "@core/types/domain-primitives";
import { composeOccurrenceId } from "@core/util/occurrence-id";
import { type LocalEventRecord } from "@web/events/types/local-event.record";
import { type OfflineDataStore } from "../../offline-data/offline-data.store";
import { type DataMigration } from "../migration.types";

export const DEMO_PIPE_OCCURRENCE_ID_MIGRATION_ID =
  "demo-pipe-occurrence-id-v1";

/** Legacy demo fixtures used `|` instead of `::` between series id and recurrence id. */
const LEGACY_DEMO_PIPE_OCCURRENCE_ID = /^demo-[a-z0-9-]+\|/;

export function isLegacyDemoPipeOccurrenceRecord(
  record: LocalEventRecord,
): boolean {
  if (record.isDemo !== true) return false;
  if (record.id.includes("::")) return false;
  if (!LEGACY_DEMO_PIPE_OCCURRENCE_ID.test(record.id)) return false;
  return record.event.recurrence.kind === "occurrence";
}

export function canonicalDemoOccurrenceIdFromLegacy(
  legacyId: string,
): EventId | null {
  const pipeIndex = legacyId.indexOf("|");
  if (pipeIndex === -1) return null;
  const seriesId = legacyId.slice(0, pipeIndex);
  const recurrenceId = legacyId.slice(pipeIndex + 1);
  if (!seriesId.startsWith("demo-")) return null;
  return EventIdSchema.parse(
    composeOccurrenceId({ eventId: seriesId, recurrenceId }),
  );
}

async function rewriteDemoPipeOccurrenceIds(
  store: OfflineDataStore,
): Promise<void> {
  const events = await store.getAllEvents();
  const knownIds = new Set(events.map((record) => record.id));

  for (const record of events) {
    if (!isLegacyDemoPipeOccurrenceRecord(record)) continue;

    const canonicalId = canonicalDemoOccurrenceIdFromLegacy(record.id);
    if (!canonicalId || canonicalId === record.id) continue;

    if (knownIds.has(canonicalId)) {
      await store.deleteEvent(record.id);
      knownIds.delete(record.id);
      continue;
    }

    const rewritten: LocalEventRecord = {
      ...record,
      id: canonicalId,
      event: { ...record.event, id: canonicalId },
    };
    await store.deleteEvent(record.id);
    await store.putEvent(rewritten);
    knownIds.delete(record.id);
    knownIds.add(canonicalId);
  }
}

export const demoPipeOccurrenceIdMigration: DataMigration = {
  id: DEMO_PIPE_OCCURRENCE_ID_MIGRATION_ID,
  description:
    "Normalize demo occurrence ids that used a pipe separator instead of ::",
  migrate: rewriteDemoPipeOccurrenceIds,
};
