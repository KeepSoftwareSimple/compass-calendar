import { type Db, type Filter } from "mongodb";
import { type DateTime } from "@core/types/domain-primitives";
import {
  type PrincipalId,
  type TenantId,
} from "@core/types/sync/identity.contracts";
import {
  type ReflectionReadRequest,
  type ReflectionReadResponse,
} from "@core/types/sync/reflection.contracts";
import { composeOccurrenceId } from "@core/util/occurrence-id";
import { projectOccurrences } from "@sync/domain/occurrence-projection";
import { SYNC_COLLECTIONS } from "@sync/storage/collections";
import {
  EventReadSchema,
  type EventRecord,
} from "@sync/storage/contracts/event.contracts";
import { hasCertifiedHistoryCoverage } from "@sync/storage/contracts/sync-resource.contracts";
import { EventRepository } from "@sync/storage/repositories/event.repository";
import { ProviderCalendarRepository } from "@sync/storage/repositories/provider-calendar.repository";
import { SyncResourceRepository } from "@sync/storage/repositories/sync-resource.repository";

/**
 * Bound recurrence work per page. A series consumes one unit per requested
 * window; single/exception facts consume one unit each. Each page rescans the
 * candidate series, so small pages make a week read quadratic in the number of
 * series: 25 took 30 sequential pages for 1,000 series.
 */
const PAGE_SIZE = 500;

// Read canonical history in pages; never widen the interactive horizon.
export async function readReflectionPage(
  db: Db,
  scope: { tenantId: TenantId; principalId: PrincipalId },
  input: ReflectionReadRequest,
  pageSize = PAGE_SIZE,
): Promise<ReflectionReadResponse> {
  const seriesWork = Math.max(1, input.windows.length);
  const [calendars, resources] = await Promise.all([
    new ProviderCalendarRepository(db).listByPrincipal(
      scope.tenantId,
      scope.principalId,
    ),
    new SyncResourceRepository(db).listEventsByPrincipal(
      scope.tenantId,
      scope.principalId,
    ),
  ]);
  const active = new Set(
    calendars
      .filter((calendar) => calendar.active)
      .map((calendar) => String(calendar._id)),
  );
  const knownProvider = new Set(
    calendars.map((calendar) => String(calendar._id)),
  );
  const calendarIds = input.calendarIds.filter(
    (id) => !knownProvider.has(id) || active.has(id),
  );
  const relevant = calendars.filter((calendar) =>
    calendarIds.includes(calendar._id),
  );
  // A staged refresh retains the already certified active archive. Coverage
  // changes only when a completed pass records its actual skipped-read result.
  const historyComplete = relevant.every((calendar) =>
    resources.some(
      (resource) =>
        resource.calendarId === calendar._id &&
        hasCertifiedHistoryCoverage(resource) &&
        resource.bootstrapState === "ready",
    ),
  );
  const collection = db.collection<EventRecord>(SYNC_COLLECTIONS.events);
  const filter = {
    tenantId: scope.tenantId,
    principalId: scope.principalId,
    calendarId: { $in: calendarIds },
    lifecycleState: "active" as const,
  };
  // Only the window-less metadata read uses oldestYear, and this sort scans the
  // whole archive, so skip it for window reads.
  const oldestQuery = input.windows.length
    ? null
    : collection
        .find(filter)
        .sort({ "schedule.start": 1 })
        .limit(1)
        .project<Pick<EventRecord, "schedule">>({
          _id: 0,
          "schedule.start": 1,
        });
  // Canonical history can contain decades of unrelated single events. Keep
  // masters for historical recurrence expansion, but only read single/exception
  // schedules that could overlap a requested window. Two days of padding keep
  // these string date comparisons conservative across all-day dates and offsets;
  // projectOccurrences remains the exact overlap authority.
  const bounds = input.windows.map((window) => ({
    start: new Date(
      Math.min(Date.parse(window.startDate), Date.parse(window.start)) -
        2 * 86_400_000,
    )
      .toISOString()
      .slice(0, 10),
    end: new Date(
      Math.max(Date.parse(window.endDate), Date.parse(window.end)) +
        2 * 86_400_000,
    )
      .toISOString()
      .slice(0, 10),
  }));
  const latestEnd = bounds
    .map((bound) => bound.end)
    .sort()
    .at(-1);
  // Separate masters from scheduled facts so each query can bound the
  // kind/start index. One union with a page-index hint scans the whole
  // archive for sparse years; unhinted unions spend the deadline planning.
  const candidates: Filter<EventRecord>[] = latestEnd
    ? [
        {
          "recurrence.kind": "seriesMaster",
          "schedule.start": { $lt: latestEnd },
        },
        {
          "recurrence.kind": { $in: ["single", "exception"] },
          $or: bounds.map((bound) => ({
            "schedule.start": { $gte: bound.start, $lt: bound.end },
          })),
        },
      ]
    : [];
  const [oldest, ...pages] = await Promise.all([
    oldestQuery?.next() ?? null,
    ...candidates.map((candidate, index) =>
      collection
        .find({
          ...filter,
          ...candidate,
          ...(input.cursor
            ? { _id: { $gt: input.cursor as EventRecord["_id"] } }
            : {}),
        })
        .hint("reflection_principal_kind_start")
        .sort({ _id: 1 })
        .limit(
          (index === 0 ? Math.floor(pageSize / seriesWork) : pageSize) + 1,
        )
        .toArray(),
    ),
  ]);
  // The extra candidate in each stream bounds the union's weighted prefix,
  // preserving the existing exclusive ID cursor without skipping either stream.
  const merged = pages
    .flat()
    .sort((a, b) => Buffer.compare(Buffer.from(a._id), Buffer.from(b._id)));
  const rows: EventRecord[] = [];
  let remaining = pageSize;
  for (const row of merged) {
    const work = row.recurrence.kind === "seriesMaster" ? seriesWork : 1;
    if (work > remaining) break;
    rows.push(row);
    remaining -= work;
  }
  const hasMore = rows.length < merged.length;
  const records = rows.map((row) => EventReadSchema.parse(row));
  const repository = new EventRepository(db);
  const [exceptions, masters] = await Promise.all([
    repository.findSeriesExceptionsBySeriesIds(
      scope.tenantId,
      scope.principalId,
      records
        .filter((record) => record.recurrence.kind === "seriesMaster")
        .map((record) => record._id),
    ),
    repository.findByIds(
      scope.tenantId,
      scope.principalId,
      records.flatMap((record) =>
        record.recurrence.kind === "exception"
          ? [record.recurrence.seriesId]
          : [],
      ),
    ),
  ]);
  const recurrenceById = new Map(
    masters.map((master) => [master._id, master.recurrence]),
  );
  const selfEmails = new Set(
    input.selfEmails.map((email) => email.toLowerCase()),
  );
  const events: ReflectionReadResponse["events"] = [];
  let truncated = false;
  for (const event of records) {
    if (
      event.content.attendees.some(
        (attendee) =>
          selfEmails.has(attendee.email.toLowerCase()) &&
          attendee.responseStatus === "declined",
      )
    )
      continue;
    const hasGuests = event.content.attendees.some(
      (attendee) =>
        !selfEmails.has(attendee.email.toLowerCase()) &&
        attendee.responseStatus !== "declined",
    );
    const excluded = (exceptions.get(event._id) ?? []).flatMap((exception) =>
      exception.recurrence.kind === "exception"
        ? [exception.recurrence.recurrenceId as DateTime]
        : [],
    );
    for (const window of input.windows) {
      const horizon =
        event.schedule.kind === "allDay"
          ? {
              start: new Date(`${window.startDate}T00:00:00Z`),
              end: new Date(`${window.endDate}T00:00:00Z`),
            }
          : { start: new Date(window.start), end: new Date(window.end) };
      let occurrences: ReturnType<typeof projectOccurrences>;
      try {
        occurrences = projectOccurrences(event, horizon, excluded, 50_000);
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        truncated = true;
        continue;
      }
      // Refuse to silently truncate exceptionally dense recurrence rules.
      if (occurrences.length >= 1000) truncated = true;
      for (const occurrence of occurrences) {
        if (occurrence.cancelled) continue;
        if (events.length >= 10_000) {
          truncated = true;
          break;
        }
        events.push({
          id: occurrence.occurrenceKey,
          eventId: event._id,
          browserId:
            event.recurrence.kind === "single"
              ? event._id
              : composeOccurrenceId(
                  event.recurrence.kind === "exception"
                    ? {
                        eventId: event.recurrence.seriesId,
                        recurrenceId: event.recurrence.recurrenceId,
                      }
                    : {
                        eventId: event._id,
                        recurrenceId: occurrence.startAt.toISOString(),
                      },
                ),
          seriesId:
            event.recurrence.kind === "exception"
              ? event.recurrence.seriesId
              : null,
          calendarId: event.calendarId,
          title: event.customizations?.title ?? event.content.title,
          schedule: occurrence.schedule,
          recurring: event.recurrence.kind !== "single",
          routine: isRoutineRecurrence(
            event.recurrence.kind === "exception"
              ? recurrenceById.get(event.recurrence.seriesId)
              : event.recurrence,
          ),
          uid:
            event.providerMetadata?.["icalUid"] ??
            event.providerMetadata?.["uid"] ??
            null,
          windowKey: window.key,
          hasGuests,
        });
      }
    }
  }
  const last = records.at(-1);
  return {
    events,
    nextCursor: hasMore && last ? last._id : null,
    oldestYear: oldest ? Number(oldest.schedule.start.slice(0, 4)) : null,
    historyComplete,
    truncated,
  };
}

function isRoutineRecurrence(
  recurrence: EventRecord["recurrence"] | undefined,
) {
  // Missing series metadata is treated conservatively for an exception.
  if (!recurrence) return true;
  return (
    recurrence.kind === "seriesMaster" &&
    recurrence.rules.some((rule) =>
      /(?:^|[;:])FREQ=(?:SECONDLY|MINUTELY|HOURLY|DAILY|WEEKLY)(?:;|$)/i.test(
        rule,
      ),
    )
  );
}
