import { type DateTime } from "@core/types/domain-primitives";
import { type EventSchedule } from "@core/types/event.contracts";
import {
  type ProviderEventVersion,
  type SyncEventContent,
} from "@core/types/sync/event.contracts";
import {
  type ConnectionId,
  type ProviderEventId,
} from "@core/types/sync/identity.contracts";
import { occurrenceScheduleAt } from "@core/util/event/occurrence-schedule";
import { providerColorOnlyPatchFlags } from "@sync/domain/color-only-update";
import {
  resolveUpdateContent,
  resolveUpdateSchedule,
} from "@sync/domain/merge-update-content";
import { type ProviderMutationDeps } from "@sync/domain/provider-command.deps";
import { matchesIntendedEdit } from "@sync/domain/provider-command.intent-match";
import {
  confirmCommand,
  confirmDeletion,
  failCommand,
  requireLinkedSeriesAt,
  resolveCommandAccessToken,
  resolveCurrentProviderEvent,
  stopCommand,
} from "@sync/domain/provider-command.internal";
import { providerLabelPatchFields } from "@sync/domain/provider-patch-fields";
import { runProviderWrite } from "@sync/domain/provider-write-ladder";
import { reprojectOccurrences } from "@sync/domain/reproject";
import { reprojectMaster } from "@sync/domain/series-exception";
import { resolveSeriesMasterForOccurrence } from "@sync/domain/series-split-successor";
import { type InvitationIntent } from "@sync/providers/provider-event-writer.port";
import { type CommandRecord } from "@sync/storage/contracts/command.contracts";
import { type EventRecord } from "@sync/storage/contracts/event.contracts";
import { type ProviderCalendarRecord } from "@sync/storage/contracts/provider-calendar.contracts";

// Provider-linked recurring scopes "this" and "thisAndFollowing".
//
// A this/thisAndFollowing scope operates on ONE instance of a provider series,
// which — unlike a cloud series exception — has no id of its own until
// resolved via writer.fetchInstanceAt. Every executor in this file and in
// provider-command.series-following.ts: resolves the instance (or, for a
// split, patches the master directly), applies the same replay-safe
// fetch-then-compare pattern executeProviderUpdate/executeProviderSeriesUpdate
// already use, and commits locally through upsertException/reprojectMaster —
// the exact local-commit shape the cloud path's
// updateCloudOccurrence/deleteCloudOccurrence/*SeriesFollowing already use
// (series-exception.ts), so a provider-linked and a cloud-only series
// converge to the same on-disk shape.
//
// A scope-"this" edit of an instance the provider reports as cancelled is how
// the web app undoes deleting one occurrence: the instance is revived (see
// reviveProviderOccurrence) rather than failing, so a deleted instance can
// always be restored.

// Apply a Compass-initiated scope-"this" edit to one occurrence of a
// provider-linked series: resolve the instance's own provider identity, then
// patch IT (never the master) — mirrors executeProviderUpdate's replay-safe
// fetch-then-compare, but against the resolved instance's location.
//
// Provider-managed events are single-only today, so this occurrence path is
// unreachable for them; managed customizations live in the single-event update
// path instead.
export async function executeProviderOccurrenceUpdate(
  deps: ProviderMutationDeps,
  command: CommandRecord,
  master: EventRecord,
  calendar: ProviderCalendarRecord,
  now: () => Date,
): Promise<CommandRecord> {
  const linked = requireLinkedSeriesAt(
    "executeProviderOccurrenceUpdate",
    "update",
    "this",
    command,
    master,
  );
  const { input, recurrenceId } = linked;

  const resolved = await resolveSeriesMasterForOccurrence(
    deps.events,
    command,
    master,
    recurrenceId,
  );
  if (!resolved.ok) {
    return failCommand(
      deps,
      command,
      "providerRejectedChange",
      linked.connectionId,
    );
  }
  master = resolved.master;
  const { connectionId, providerEventId: seriesProviderEventId } =
    requireLinkedSeriesAt(
      "executeProviderOccurrenceUpdate",
      "update",
      "this",
      command,
      master,
    );

  // Guest-list editing is whole-event/whole-series only in v1: a replace on a
  // "this" scope has no defined per-occurrence semantics yet, so refuse typed
  // rather than silently preserving — dropped intent would read as a
  // successful guest edit that never happened.
  if (input.attendeesEdit === "replace") {
    return failCommand(deps, command, "unsupportedCapability", connectionId);
  }

  const token = await resolveCommandAccessToken(deps, command, connectionId);
  if (!token.ok) return token.command;
  const { accessToken } = token;

  const read = await runProviderWrite(() =>
    deps.writer.fetchInstanceAt({
      accessToken,
      calendarId: calendar.providerCalendarId,
      seriesProviderEventId,
      originalStartAt: recurrenceId,
      scheduleKind: master.schedule.kind,
    }),
  );
  if (!read.ok) return stopCommand(deps, command, read.stop, connectionId);
  if (read.value?.kind === "cancellation") {
    // A tombstone carries no content or schedule: fall back to the series'
    // own values for that instant.
    return reviveProviderOccurrence(deps, command, master, now, {
      accessToken,
      calendarId: calendar.providerCalendarId,
      providerEventId: read.value.providerEventId,
      recurrenceId,
      connectionId,
      invitation: input.invitation,
      content: resolveUpdateContent(
        master.content,
        input.content,
        master.content,
      ),
      schedule: resolveUpdateSchedule(
        input.schedule,
        occurrenceScheduleAt(master.schedule, recurrenceId),
      ),
    });
  }

  // A read that comes back without any instance (never materialized at that
  // instant) fails the command: there is nothing to override.
  const fetched = await resolveCurrentProviderEvent(
    deps,
    command,
    connectionId,
    async () => read.value,
    {
      absentFailureReason: "providerRejectedChange",
      absentLogMessage: `provider instance not found at recurrenceId ${recurrenceId}`,
    },
  );
  if (!fetched.ok) return fetched.command;
  const instance = fetched.current;

  const content = resolveUpdateContent(
    master.content,
    input.content,
    instance.content,
  );
  const schedule = resolveUpdateSchedule(input.schedule, instance.schedule);
  const providerEventId = instance.providerEventId;
  const location = {
    accessToken,
    calendarId: calendar.providerCalendarId,
    providerEventId,
  };

  // An occurrence override is always a standalone provider event, resolved
  // off the series by fetchInstanceAt — "instance", not "single": Google
  // rejects a `recurrence` key at all on that kind of event (see
  // ProviderWriteRecurrence).
  if (
    matchesIntendedEdit(instance, content, schedule, {
      kind: "instance",
    })
  ) {
    return commitProviderOccurrenceOverride(
      deps,
      command,
      master,
      recurrenceId,
      content,
      schedule,
      providerEventId,
      instance.providerVersion,
      now,
    );
  }

  let activeInstance = instance;
  let activeProviderEventId = providerEventId;
  let activeLocation = location;
  const patchFlags = providerColorOnlyPatchFlags(
    command,
    master.content,
    content,
  );

  for (let attempt = 0; attempt < 2; attempt++) {
    const patchResult = await runProviderWrite(() =>
      deps.writer.patchEvent({
        ...activeLocation,
        ...providerLabelPatchFields(activeInstance),
        expectedVersion: command.expectedVersion,
        content,
        schedule,
        recurrence: { kind: "instance" },
        invitation: input.invitation,
        ...patchFlags,
      }),
    );
    if (patchResult.ok) {
      const result = patchResult.value;
      return commitProviderOccurrenceOverride(
        deps,
        command,
        master,
        recurrenceId,
        content,
        schedule,
        activeProviderEventId,
        result.providerVersion,
        now,
      );
    }
    const shouldRetry =
      attempt === 0 &&
      patchResult.stop.kind === "failed" &&
      patchResult.stop.reason === "providerRejectedChange";
    if (!shouldRetry) {
      return stopCommand(deps, command, patchResult.stop, connectionId);
    }

    const refetched = await resolveCurrentProviderEvent(
      deps,
      command,
      connectionId,
      () =>
        deps.writer.fetchInstanceAt({
          accessToken,
          calendarId: calendar.providerCalendarId,
          seriesProviderEventId,
          originalStartAt: recurrenceId,
          scheduleKind: master.schedule.kind,
        }),
    );
    if (!refetched.ok) return refetched.command;
    activeInstance = refetched.current;
    activeProviderEventId = activeInstance.providerEventId;
    activeLocation = {
      accessToken,
      calendarId: calendar.providerCalendarId,
      providerEventId: activeProviderEventId,
    };
  }

  return failCommand(deps, command, "providerRejectedChange", connectionId);
}

// Undo of a scope-"this" delete: the provider still holds the instance as a
// cancelled tombstone, so patch it back to confirmed, then commit it like any
// other override.
async function reviveProviderOccurrence(
  deps: ProviderMutationDeps,
  command: CommandRecord,
  master: EventRecord,
  now: () => Date,
  target: {
    accessToken: string;
    calendarId: string;
    providerEventId: string;
    recurrenceId: DateTime;
    connectionId: ConnectionId;
    invitation: InvitationIntent;
    content: SyncEventContent;
    schedule: EventSchedule;
  },
): Promise<CommandRecord> {
  const { content, schedule } = target;
  const result = await runProviderWrite(() =>
    deps.writer.patchEvent({
      accessToken: target.accessToken,
      calendarId: target.calendarId,
      providerEventId: target.providerEventId,
      expectedVersion: null,
      content,
      schedule,
      recurrence: { kind: "instance" },
      invitation: target.invitation,
      revive: true,
    }),
  );
  if (!result.ok) {
    return stopCommand(deps, command, result.stop, target.connectionId);
  }
  return commitProviderOccurrenceOverride(
    deps,
    command,
    master,
    target.recurrenceId,
    content,
    schedule,
    target.providerEventId,
    result.value.providerVersion,
    now,
  );
}

// Commit a live occurrence override locally: upsert the exception carrying
// the INSTANCE's own provider identity (never the master's — see
// upsertException's providerIdentity param), reproject the master to exclude
// that instant, then project the exception's own occurrence. Shared by a
// scope-"this" edit and a per-occurrence rsvp — same on-disk shape, same
// identity, different content.
export async function commitProviderOccurrenceOverride(
  deps: ProviderMutationDeps,
  command: CommandRecord,
  master: EventRecord,
  recurrenceId: DateTime,
  content: SyncEventContent,
  schedule: EventSchedule,
  providerEventId: string,
  providerVersion: string,
  now: () => Date,
): Promise<CommandRecord> {
  const exception = await deps.events.upsertException(
    master,
    recurrenceId,
    {
      content,
      schedule,
      cancelled: false,
      providerIdentity: {
        providerEventId: providerEventId as ProviderEventId,
        providerVersion: providerVersion as ProviderEventVersion,
      },
    },
    now(),
  );
  await reprojectMaster(deps, command, master, now);
  await reprojectOccurrences(deps.occurrences, exception, now);

  return confirmCommand(deps, command, providerEventId, providerVersion);
}

// Apply a Compass-initiated scope-"this" delete to one occurrence of a
// provider-linked series: resolve the instance, delete IT at the provider
// (Google represents this as cancelling that one instance — the series and
// every other instance are untouched), then cancel the local tombstone.
// Idempotent: an already-cancelled or never-materialized instance converges
// to the same local tombstone without a second provider call, mirroring how
// a whole-event delete treats an already-absent target as success.
export async function executeProviderOccurrenceDelete(
  deps: ProviderMutationDeps,
  command: CommandRecord,
  master: EventRecord,
  calendar: ProviderCalendarRecord,
  now: () => Date,
): Promise<CommandRecord> {
  const linked = requireLinkedSeriesAt(
    "executeProviderOccurrenceDelete",
    "delete",
    "this",
    command,
    master,
  );
  const { input, recurrenceId } = linked;

  const resolved = await resolveSeriesMasterForOccurrence(
    deps.events,
    command,
    master,
    recurrenceId,
  );
  if (!resolved.ok) {
    return failCommand(
      deps,
      command,
      "providerRejectedChange",
      linked.connectionId,
    );
  }
  master = resolved.master;
  const { connectionId, providerEventId: seriesProviderEventId } =
    requireLinkedSeriesAt(
      "executeProviderOccurrenceDelete",
      "delete",
      "this",
      command,
      master,
    );

  const token = await resolveCommandAccessToken(deps, command, connectionId);
  if (!token.ok) return token.command;
  const { accessToken } = token;

  const fetchInstanceResult = await runProviderWrite(() =>
    deps.writer.fetchInstanceAt({
      accessToken,
      calendarId: calendar.providerCalendarId,
      seriesProviderEventId,
      originalStartAt: recurrenceId,
      scheduleKind: master.schedule.kind,
    }),
  );
  if (!fetchInstanceResult.ok) {
    return stopCommand(deps, command, fetchInstanceResult.stop, connectionId);
  }
  const instance =
    fetchInstanceResult.value?.kind === "event" &&
    fetchInstanceResult.value.providerEventId !== seriesProviderEventId
      ? fetchInstanceResult.value
      : null;

  if (instance) {
    const deleteResult = await runProviderWrite(() =>
      deps.writer.deleteEvent({
        accessToken,
        calendarId: calendar.providerCalendarId,
        providerEventId: instance.providerEventId,
        // Unconditional, same rationale as the whole-event delete: cancelling
        // one instance is not conditioned on its version.
        expectedVersion: null,
        invitation: input.invitation,
      }),
    );
    if (!deleteResult.ok) {
      return stopCommand(deps, command, deleteResult.stop, connectionId);
    }
  }

  const exception = await deps.events.upsertException(
    master,
    recurrenceId,
    {
      content: master.content,
      schedule: occurrenceScheduleAt(master.schedule, recurrenceId),
      cancelled: true,
      // `null`, not omitted: this exception is provider-linked (master is),
      // and omitting would fall back to the master's own providerEventId —
      // colliding the provider_event_identity unique index the master
      // already occupies. When the instance is already gone at the provider
      // there is no live counterpart to record.
      providerIdentity: instance
        ? {
            providerEventId: instance.providerEventId as ProviderEventId,
            providerVersion: instance.providerVersion as ProviderEventVersion,
          }
        : null,
    },
    now(),
  );
  await reprojectMaster(deps, command, master, now);
  await reprojectOccurrences(deps.occurrences, exception, now);

  // No live provider target for this command once the instance is cancelled,
  // which is exactly what confirmDeletion settles a whole-event delete with.
  return confirmDeletion(deps, command);
}
