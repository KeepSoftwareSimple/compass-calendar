import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import { type EventId, EventIdSchema } from "@core/types/domain-primitives";
import { type Event, type EventSchedule } from "@core/types/event.contracts";
import { type RsvpResponseStatus } from "@core/types/event-attendance.contracts";
import {
  type CreateEventInput,
  type RecurrenceScope,
  type ReplaceEventInput,
  type RsvpEventInput,
} from "@core/types/event-command.contracts";
import { eventSchedulesEqual } from "@core/util/event/event-schedule-equal";
import { shiftSeriesScheduleByOccurrenceEdit } from "@core/util/event/shift-series-schedule-by-occurrence-edit";
import { decodeOccurrenceId } from "@core/util/occurrence-id";
import {
  getApiErrorCode,
  isAbortError,
  isApiError,
} from "@web/api/util/api.util";
import { track } from "@web/auth/posthog/track";
import { connectionProviderKind } from "@web/auth/providers/connection-provider.util";
import { isCalendarReconnectRequired } from "@web/auth/providers/reconnect.calendar";
import {
  selectSyncConnections,
  useUserMetadataStore,
} from "@web/auth/state/user-metadata.store";
import { billingQueryKeys } from "@web/billing/billing.query";
import {
  blockAwaitingCheckoutEventWrite,
  requestTrialStep,
} from "@web/billing/trial-step-request";
import { calendarQueryKeys } from "@web/calendars/calendar.query";
import {
  buildCalendarLookup,
  isEventReadOnly,
} from "@web/calendars/useCalendarLookup";
import {
  handleError,
  isSyncUnavailablePendingError,
} from "@web/common/utils/event/event.util";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import { showConferenceLinkAddedToast } from "@web/common/utils/toast/conference-link-added.toast";
import {
  showDeletedToast,
  showGuestNotifiedDeletedToast,
} from "@web/common/utils/toast/deleted-toast.util";
import { showErrorToast } from "@web/common/utils/toast/error-toast.util";
import { showGoogleReconnectToast } from "@web/common/utils/toast/google-reconnect.toast";
import {
  dismissRecurrenceScopeToast,
  dismissRecurrenceScopeToastFor,
  showRecurrenceScopeSuccessToast,
} from "@web/common/utils/toast/recurrence-scope.toast";
import { noteFirstRealEventCreated } from "@web/components/FirstEventPrompt/first-event.store";
import { EventApi } from "@web/events/event.api";
import { editableContent } from "@web/events/grid-event-draft.adapter";
import {
  mergeReplaceInput,
  optimisticEventFromCreate,
  resolveRecurringReplaceTarget,
  rsvpEventContent,
  seriesIdOf,
  seriesWriteKey,
} from "@web/events/mutations/event-mutation-optimistic.util";
import {
  calendarIdFromMutationInput,
  resolveMutationProvider,
} from "@web/events/mutations/mutation-provider.util";
import {
  applyEventProjectionAcrossQueries,
  eventBelongsToEntry,
  findEventInCache,
  findOccurrenceInCacheByRecurrenceId,
  findSeriesEventsInCache,
  getEventQueryEntries,
  insertEventIntoQueries,
  isEventQueryKey,
  patchEventInQueries,
  removeEventFromQueries,
  upsertEventAcrossQueries,
} from "@web/events/queries/event.query.cache";
import {
  flushOwedEventInvalidation,
  invalidateAllEventQueries,
  markEventInvalidationOwed,
} from "@web/events/queries/event.query.invalidation";
import { eventQueryKeys } from "@web/events/queries/event.query.keys";
import { type NormalizedEventQueryData } from "@web/events/queries/event.query.types";
import {
  projectRecurringDelete,
  projectRecurringEdit,
  projectSeriesMaterialization,
  projectSeriesRulesChange,
} from "@web/events/recurrence/projectRecurringEdit";
import { type RecurrenceScopePromotion } from "@web/events/recurrence/recurrence-scope";
import {
  isRecurrenceScopeEditAskDeclined,
  type RecurrenceScopeAskTiming,
  type RecurrenceScopeOpportunity,
  recurrenceScopeOpportunityActions,
  useRecurrenceScopeOpportunityStore,
} from "@web/events/recurrence/recurrence-scope-opportunity.store";
import { type EventRepositorySource } from "@web/events/repositories/event.repository.factory";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import { type EventRepository } from "@web/events/repositories/event.repository.types";
import { getEventRepositoryBySource } from "@web/events/repositories/event.repository.util";
import {
  isRestoringHistory,
  type UndoHistoryEntry,
  undoHistoryActions,
} from "@web/events/stores/undo.store";
import { guestsNotifiedOnDelete } from "./delete-guest-notice";
import {
  type EventMutationOperation,
  eventMutationKeys,
} from "./event.mutation.keys";
import {
  claimCoalescedReplaceSignal,
  completedEventWrite,
  hasOtherPendingWriteForKey,
  isSkippedEventWrite,
  isSupersededByLaterEditWrite,
  markAnonymousEventWrite,
  noteAnonymousWriteEngagementIfEligible,
  notifiedGuestsOf,
  type PrecedingEventWrites,
  precedingCreateOk,
  precedingDeleteOk,
  releaseCoalescedReplaceSignal,
  skippedEventWrite,
  waitForPrecedingEventWrites,
} from "./event.mutation.runtime";
import {
  snapshotEventCreateHistory,
  snapshotEventDeleteHistory,
  snapshotEventEditHistory,
  snapshotRsvpHistory,
  UNRECORDED_HISTORY_ENTRY,
  undoEntryForWrite,
} from "./event.mutation-history";
import {
  eventWriteRetryDelay,
  shouldRetryEventWrite,
} from "./event-write-retry";

type EventMutationContext = {
  previousQueries: Array<[QueryKey, unknown]>;
};

function restoreWriteKeyFromSnapshot(
  queryClient: ReturnType<typeof useQueryClient>,
  writeKey: EventId,
  previousQueries: Array<[QueryKey, unknown]>,
) {
  const snapByKey = new Map(
    previousQueries.map(([queryKey, data]) => [
      JSON.stringify(queryKey),
      data as NormalizedEventQueryData | undefined,
    ]),
  );

  for (const [
    queryKey,
    current,
  ] of queryClient.getQueriesData<NormalizedEventQueryData>({
    queryKey: eventQueryKeys.all,
  })) {
    if (!current || !isEventQueryKey(queryKey)) continue;
    const snap = snapByKey.get(JSON.stringify(queryKey));
    const snapEvent = snap?.entities[writeKey];
    const currentEvent = current.entities[writeKey];
    if (!snapEvent && !currentEvent) continue;

    const entities = { ...current.entities };
    let ids = [...current.ids];
    if (snapEvent) {
      entities[writeKey] = snapEvent;
      if (!ids.includes(writeKey)) ids = [...ids, writeKey];
    } else {
      delete entities[writeKey];
      ids = ids.filter((candidate) => candidate !== writeKey);
    }
    // Preserve optional fields like demoEventIds on the query payload.
    queryClient.setQueryData(queryKey, { ...current, ids, entities });
  }
}

// Remote/sync treat scope-"all" schedule as the series master. The client
// still sends an occurrence's absolute schedule (same shape local IndexedDB
// rebases in replaceSeries), so rebase onto a pre-optimistic master snapshot
// before submit. Snapshotting matters: optimistic rules edits can rewrite the
// cached series row with the occurrence's absolute schedule before mutationFn
// runs. thisAndFollowing keeps the absolute schedule as remainder DTSTART.
// Local source skips this — LocalEventRepository already applies the delta.
function snapshotSeriesMasterSchedule(
  queryClient: ReturnType<typeof useQueryClient>,
  source: EventRepositorySource,
  id: EventId,
): EventSchedule | undefined {
  const parts = decodeOccurrenceId(id);
  if (!parts) return undefined;
  const master = findEventInCache(
    queryClient,
    EventIdSchema.parse(parts.eventId),
    source,
  );
  return master?.recurrence.kind === "series" ? master.schedule : undefined;
}

const SERIES_BASE_MISSING_MESSAGE =
  "This series is still loading. Reload the page and try again.";

export const PROVIDER_MANAGED_SCHEDULE_TOAST =
  "This event's time follows your calendar provider and can't be moved in Compass.";

// A remote scope-"all" edit addressed through an occurrence needs the series
// base to rebase the occurrence's dates onto. Without it the absolute dates
// would become the series start: sync moves the master to them and shifts
// every instance by the same distance. Resolved BEFORE a mutation is queued,
// because a queued promotion coalesces the narrow write away and a failure
// after that point would lose both edits — so the lookup and the refusal are
// one step, shared by the replace entry point and a promotion.
type SeriesMasterScheduleResult =
  | { ok: true; schedule: EventSchedule | undefined }
  | { ok: false };

const NO_SERIES_MASTER_SCHEDULE: SeriesMasterScheduleResult = {
  ok: true,
  schedule: undefined,
};

function resolveSeriesMasterSchedule(
  queryClient: ReturnType<typeof useQueryClient>,
  source: EventRepositorySource,
  id: EventId,
  scope: RecurrenceScope,
): SeriesMasterScheduleResult {
  if (source !== "remote" || scope !== "all") return NO_SERIES_MASTER_SCHEDULE;
  const schedule = snapshotSeriesMasterSchedule(queryClient, source, id);
  if (schedule === undefined && decodeOccurrenceId(id) !== null) {
    return { ok: false };
  }
  return { ok: true, schedule };
}

function isOccurrenceThisScopeAsk(
  original: Event | null | undefined,
  scope: RecurrenceScope,
): original is Event {
  return (
    original != null &&
    original.recurrence.kind === "occurrence" &&
    scope === "this" &&
    !isRestoringHistory()
  );
}

function resolveRemoteReplaceSchedule(
  source: EventRepositorySource,
  id: EventId,
  input: ReplaceEventInput,
  seriesMasterSchedule: EventSchedule | undefined,
): ReplaceEventInput {
  if (source !== "remote" || input.scope !== "all") return input;
  if (input.schedule === undefined) return input;

  const parts = decodeOccurrenceId(id);
  if (!parts) return input;
  // Backstop for the entry-point check above; never send absolute dates.
  if (!seriesMasterSchedule) throw new Error(SERIES_BASE_MISSING_MESSAGE);

  return {
    ...input,
    schedule: shiftSeriesScheduleByOccurrenceEdit(
      seriesMasterSchedule,
      parts.recurrenceId,
      input.schedule,
    ),
  };
}

// The envelope every serialized event mutation's variables carry: the write
// key they serialize against, plus the optional riders buildMutation's shared
// onMutate/onError/onSuccess read. Declaring them once here is what lets those
// callbacks reach the riders through the generic instead of casting each
// operation's variables shape back open at every use.
type EventWriteVariables = {
  writeKey: EventId;
  callbacks?: EventMutationCallbacks;
  undoEntry?: UndoHistoryEntry;
  // Set when this write opened an "Apply to series?" ask that a failure must
  // retire (delete and replace only).
  opportunityId?: number;
  skipRepository?: boolean;
  deletedToast?: boolean;
};

type CreateVariables = EventWriteVariables & {
  input: CreateEventInput;
};
type ReplaceVariables = EventWriteVariables & {
  id: EventId;
  input: ReplaceEventInput;
  originalOverride?: Event;
  // Captured before optimistic cache writes so remote scope-all rebasing
  // cannot read a master row that projectSeriesRulesChange already polluted
  // with the occurrence's absolute schedule.
  seriesMasterSchedule?: EventSchedule;
};
type DeleteVariables = EventWriteVariables & {
  id: EventId;
  scope: RecurrenceScope;
  skipRepository: boolean;
  originalOverride?: Event;
  // Guests the calendar emails the cancellation; empty notifies no one.
  notifyGuests?: string[];
};
type RsvpVariables = EventWriteVariables & {
  id: EventId;
  input: RsvpEventInput;
  // The connected account answering — the self attendee entry is matched by
  // the calendar's account email, case-insensitively (same rule sync applies).
  accountEmail: string;
};

export type RsvpPayload = {
  id: EventId;
  responseStatus: RsvpResponseStatus;
  scope: RsvpEventInput["scope"];
  accountEmail: string;
};

export type EventMutationCallbacks = {
  onSuccess?: () => void;
  onError?: () => void;
  onOptimisticApplied?: () => void;
  onOptimisticRollback?: () => void;
};

export type EventMutations = {
  create: (input: CreateEventInput, callbacks?: EventMutationCallbacks) => void;
  replace: (
    // `scopeAsk: "deferred"` holds the "Apply to series?" ask until the
    // keyboard burst that is producing these writes ends (Shift released);
    // "skip" means the user already chose this occurrence only.
    payload: {
      id: EventId;
      input: ReplaceEventInput;
      scopeAsk?: RecurrenceScopeAskTiming;
    },
    callbacks?: EventMutationCallbacks,
  ) => boolean;
  delete: (payload: {
    id: EventId;
    scope: RecurrenceScope;
    scopeAsk?: "skip";
  }) => void;
  rsvp: (payload: RsvpPayload) => void;
  promoteRecurring: (
    opportunity: RecurrenceScopeOpportunity,
    scope: RecurrenceScopePromotion,
  ) => void;
};

export type EventMutationDependencies = {
  source?: EventRepositorySource;
  repository?: EventRepository;
  markWrite?: () => Promise<unknown>;
  reportError?: (error: Error, onRetry?: () => void) => void;
  /** Delay before re-sending a write the backend never answered. */
  writeRetryDelay?: (attempt: number) => number;
};

export function useEventMutations(
  dependencies: EventMutationDependencies = {},
): EventMutations {
  const queryClient = useQueryClient();
  const activeSource = useEventRepositorySource();
  const source = dependencies.source ?? activeSource;
  const repository = useMemo(
    () => dependencies.repository ?? getEventRepositoryBySource(source),
    [dependencies.repository, source],
  );
  const markWrite = dependencies.markWrite ?? markAnonymousEventWrite;
  const noteAnonymousWriteEngagement =
    dependencies.markWrite === undefined
      ? noteAnonymousWriteEngagementIfEligible
      : undefined;
  const baseReportError = dependencies.reportError ?? handleError;
  const writeRetryDelay = dependencies.writeRetryDelay ?? eventWriteRetryDelay;
  const reportError = (
    error: Error,
    onRetry?: () => void,
    variables?: EventWriteVariables,
  ) => {
    const provider = variables
      ? resolveMutationProvider(queryClient, {
          writeKey: variables.writeKey,
          calendarId: calendarIdFromMutationInput(
            "input" in variables ? variables.input : undefined,
          ),
        })
      : undefined;
    baseReportError(error, onRetry, { provider });
  };

  // Re-dispatch seams for the "Try again" toast, filled in below once the
  // mutations exist. onError can't reach its own mutation object, and going
  // back through `.mutate` (rather than re-calling mutationFn) is what
  // re-applies the optimistic edit and re-runs rollback on a second failure.
  const redispatch = useRef<
    Partial<Record<EventMutationOperation, (variables: never) => void>>
  >({});

  // Shared by the create and replace optimistic callbacks: the query-cache
  // ranges a series expansion should materialize instances into.
  const cachedRanges = () =>
    getEventQueryEntries(queryClient, { source }).map(({ metadata }) => ({
      start: metadata.start,
      end: metadata.end,
    }));

  // Backstop only - the real enforcement is the UI gates (cards, shortcuts,
  // context menu, form) that block a read-only mutation before it ever
  // reaches here (packet 08 step 8). Reads the calendars query's cache
  // snapshot directly via `queryClient.getQueryData` rather than calling
  // useCalendarLookup()/useCalendarsQuery() as hooks, which would pull in
  // useSession() as a new dependency this hook doesn't otherwise have -
  // this hook's existing test harness (useEventMutations.test.tsx) renders
  // it with a bare QueryClientProvider, no session/auth context. A cache
  // miss (calendars not fetched yet) resolves the same way an unresolved
  // calendarId does in isEventReadOnly - fails open as writable.
  //
  // useCallback (not a plain closure) so this has a referentially stable
  // identity across renders when `queryClient` doesn't change - the mutate
  // object below is memoized on it, and a fresh function reference every
  // render would recompute that memo on every render too.
  const isTargetReadOnly = useCallback(
    (event: Event | null): boolean => {
      if (!event) return false;
      const lookup = buildCalendarLookup(
        queryClient.getQueryData<Calendar[]>(calendarQueryKeys.all),
      );
      return isEventReadOnly(
        lookup,
        event.calendarId,
        event.content.kind === "busy",
      );
    },
    [queryClient],
  );

  const guestsToNotify = useCallback(
    (event: Event | null | undefined): string[] => {
      const calendars =
        queryClient.getQueryData<Calendar[]>(calendarQueryKeys.all) ?? [];
      return guestsNotifiedOnDelete(
        event,
        calendars.find(({ id }) => id === event?.calendarId),
      );
    },
    [queryClient],
  );

  const blockReconnectRequiredCalendar = useCallback(
    (calendarId: Event["calendarId"] | null | undefined): boolean => {
      if (!calendarId) return false;
      const calendars =
        queryClient.getQueryData<Calendar[]>(calendarQueryKeys.all) ?? [];
      const calendar = calendars.find((entry) => entry.id === calendarId);
      if (!calendar || !isCalendarReconnectRequired(calendar)) return false;

      const connection = selectSyncConnections(
        useUserMetadataStore.getState(),
      ).find(
        (entry) =>
          entry.accountEmail === calendar.accountEmail &&
          connectionProviderKind(entry) === calendar.provider,
      );
      showGoogleReconnectToast({
        connectionId: connection?.id,
        accountEmail: calendar.accountEmail,
        provider: calendar.provider === "local" ? undefined : calendar.provider,
      });
      console.warn(
        `[useEventMutations] blocked write on reconnect-required calendar ${calendarId}`,
      );
      return true;
    },
    [queryClient],
  );

  // Snapshot + conditional rollback: a failed mutation restores its pre-image.
  // Alone in flight → full query restore. Concurrent writes → restore only
  // entities owned by this writeKey so another event's optimistic update is
  // preserved. Settle-time invalidation still converges to server truth once
  // no event mutation remains in flight. Invalidation is deferred to a
  // macrotask because a settling mutation still counts as pending during its
  // own onSettled — deferring lets simultaneous settles reliably observe
  // count 0 instead of each seeing the other and skipping.
  //
  // The count>0 branch marks the invalidation OWED rather than dropping it.
  // Every mutation's onSettled runs this same function, so whichever one
  // finishes last will eventually observe count 0 and flush it — without
  // this, a settle whose deferred check raced a brand-new mutation starting
  // could silently never invalidate, leaving an edit/delete that already
  // failed server-side (or an SSE signal that arrived mid-burst) stuck
  // showing stale optimistic state until an unrelated refetch happened to
  // cover it.
  const settle = () => {
    setTimeout(() => {
      if (
        queryClient.isMutating({ mutationKey: eventMutationKeys.all }) === 0
      ) {
        invalidateAllEventQueries(queryClient);
        flushOwedEventInvalidation(queryClient);
      } else {
        markEventInvalidationOwed(queryClient);
      }
    }, 0);
  };
  const buildMutation = <Variables extends EventWriteVariables>(
    operation: EventMutationOperation,
    mutationFn: (variables: Variables) => Promise<unknown>,
    optimistic: (variables: Variables) => void | Promise<void>,
  ) => ({
    mutationKey: eventMutationKeys.operation(operation),
    mutationFn,
    // A write the backend never answered (deploy restart, dropped
    // connection, gateway 502/503/504) is re-sent automatically. The
    // optimistic edit stays on screen and the mutation stays pending while
    // it retries, so a save made mid-deploy lands instead of rolling back.
    // Paused, not failed, while the browser reports offline (TanStack's
    // default online network mode).
    retry: shouldRetryEventWrite,
    retryDelay: (attempt: number) => writeRetryDelay(attempt),
    onMutate: async (variables: Variables): Promise<EventMutationContext> => {
      await queryClient.cancelQueries({ queryKey: eventQueryKeys.all });
      const previousQueries = queryClient.getQueriesData<unknown>({
        queryKey: eventQueryKeys.all,
      });
      const pendingOptimistic = optimistic(variables);
      if (pendingOptimistic) await pendingOptimistic;
      // Callers that tear down their own pre-save UI (the event form's grid
      // draft) run it here so the teardown lands in the same task — and so
      // the same React commit — as the cache write. useBaseQuery recomputes
      // getOptimisticResult on every render, so the re-render the teardown
      // itself triggers already shows the inserted event: the grid never
      // paints a frame with neither the draft nor the saved card.
      variables.callbacks?.onOptimisticApplied?.();
      return { previousQueries };
    },
    onError: (
      error: Error,
      variables: Variables,
      context: EventMutationContext | undefined,
    ) => {
      if (
        isApiError(error) &&
        getApiErrorCode(error) === "BILLING_REQUIRED" &&
        operation !== "rsvp"
      ) {
        void queryClient.invalidateQueries({
          queryKey: billingQueryKeys.status,
        });
        void requestTrialStep({
          trigger: "write",
          eventAction: operation,
          serverBillingRequired: true,
        });
      }
      reportError(
        error,
        () =>
          // A fresh object, not the original: the write-serialization queue
          // identifies a mutation by its variables *reference*, so replaying
          // the same one resolves back to this failed mutation and the retry
          // is skipped as superseded by itself.
          redispatch.current[operation]?.({ ...variables } as never),
        variables,
      );
      const { opportunityId } = variables;
      if (opportunityId) {
        // Complete before dismissing to prevent a synchronous onClose from
        // recording a decline on a failed save (which is not user intent).
        const opportunity =
          useRecurrenceScopeOpportunityStore.getState().opportunity;
        recurrenceScopeOpportunityActions.complete(opportunityId);
        if (opportunity?.id === opportunityId) {
          dismissRecurrenceScopeToastFor(opportunity);
        } else {
          dismissRecurrenceScopeToast(opportunityId);
        }
      }
      if (!context) return;
      // Sync may already hold this command while the HTTP response timed out.
      // Keep the optimistic edit so the grid matches what Compass is retrying.
      if (isSyncUnavailablePendingError(error)) {
        return;
      }
      // TanStack still counts *this* mutation as pending while onError runs
      // (it dispatches status "error" only afterwards), so isMutating === 1
      // means we are alone and a full snapshot restore is safe.
      const pendingEventMutations = queryClient.isMutating({
        mutationKey: eventMutationKeys.all,
      });
      if (pendingEventMutations <= 1) {
        for (const [queryKey, data] of context.previousQueries) {
          queryClient.setQueryData(queryKey, data);
        }
        variables.callbacks?.onOptimisticRollback?.();
        return;
      }
      // Another mutation shares this write key (newer optimistic edit) — leave
      // the cache alone so we do not clobber it. Deletes wait for settle when
      // concurrent (recurring deletes touch more than writeKey). Different-key
      // create/replace concurrency restores only entities[writeKey].
      if (
        operation === "delete" ||
        hasOtherPendingWriteForKey(queryClient, variables.writeKey, variables)
      ) {
        return;
      }
      restoreWriteKeyFromSnapshot(
        queryClient,
        variables.writeKey,
        context.previousQueries,
      );
      variables.callbacks?.onOptimisticRollback?.();
    },
    onSuccess: (data: unknown, variables: Variables) => {
      const skipped = isSkippedEventWrite(data);
      // A skipped write never landed, except skipRepository deletes which have
      // nothing to persist and still use the Deleted toast.
      if (skipped && !variables.skipRepository) return;
      // The guest already has the cancellation email, so this delete is not
      // undoable: bringing the event back would leave them told it's off.
      const notifiedGuests = notifiedGuestsOf(data);
      if (notifiedGuests.length > 0) {
        // The series ask owns the toast while it's up; don't replace it.
        if (variables.deletedToast !== undefined) {
          showGuestNotifiedDeletedToast(notifiedGuests);
        }
        return;
      }
      if (!skipped && variables.undoEntry) {
        undoHistoryActions.record(variables.undoEntry);
      }
      if (variables.deletedToast !== undefined) {
        showDeletedToast(variables.deletedToast);
      }
    },
    onSettled: settle,
  });
  // Shared by every mutationFn below: wait for earlier writes to the same
  // event to finish, run the repository write only if `canWrite` says the
  // preceding outcome allows it, then mark the write regardless.
  const writeAfterPreceding = async (
    writeKey: string,
    variables: unknown,
    canWrite: (preceding: PrecedingEventWrites) => boolean,
    write: () => Promise<unknown>,
    { coalesce = false }: { coalesce?: boolean } = {},
  ): Promise<boolean> => {
    const preceding = await waitForPrecedingEventWrites(
      queryClient,
      writeKey,
      variables,
    );
    const superseded = () =>
      coalesce &&
      isSupersededByLaterEditWrite(queryClient, writeKey, variables);
    // A newer edit for this event is already queued and will persist the final
    // state, so this write is redundant — skip the network call but still mark
    // the write (anon-change tracking) so a burst collapses to one request.
    if (superseded()) {
      await markWrite();
      return false;
    }
    let wrote = canWrite(preceding);
    if (wrote) {
      try {
        await write();
      } catch (error) {
        if (isAbortError(error)) {
          wrote = false;
        } else {
          throw error;
        }
      }
    }
    if (superseded()) {
      await markWrite();
      return false;
    }
    await markWrite();
    if (wrote) await noteAnonymousWriteEngagement?.();
    return wrote;
  };

  const createMutation = useMutation(
    buildMutation<CreateVariables>(
      "create",
      async (variables) => {
        // Undo-of-delete restores via create with the original id; waiting
        // here keeps the POST from landing before the DELETE server-side.
        // Normal creates use fresh ids and resolve immediately.
        // The server's answer to a create that asked for a meeting link
        // carries the minted URL (the backend re-reads the stored event);
        // every other create discards the response, as before.
        let created: Event | undefined;
        const wrote = await writeAfterPreceding(
          variables.writeKey,
          variables,
          precedingDeleteOk,
          // Wire boundary: strip to the editable subset here, not at the
          // callers (useUndoRedo replays a full cached Event's content on
          // purpose, to keep it for the optimistic insert above). This is
          // the one place every create funnels through, so it's the only
          // spot that needs to know the write schema is stricter than the
          // read shape.
          async () => {
            created = await repository.create({
              ...variables.input,
              content: editableContent(variables.input.content),
            });
          },
        );
        // Only past this point did the write actually land - a throw above
        // (network/validation failure) skips this, so a failed create never
        // retires the first-event prompt the way a genuine one does.
        if (wrote && !variables.input.restore) {
          noteFirstRealEventCreated();
          track("event_created", {
            event_source: source,
            recurrence:
              variables.input.recurrence.kind === "series"
                ? "series"
                : "single",
            with_conference: Boolean(variables.input.createConference),
          });
        }
        if (
          wrote &&
          variables.input.createConference &&
          created?.content.kind === "details" &&
          created.content.conference
        ) {
          showConferenceLinkAddedToast(created.content.conference);
        }
        return wrote ? completedEventWrite : skippedEventWrite;
      },
      ({ input }) => {
        const event = optimisticEventFromCreate(input);
        // A recurring create's base is metadata-only (the grid filters
        // series bases), so expand its instances too or the event would be
        // invisible until the settle refetch. The rrule bridge loads only
        // for a series. Non-series creates stay synchronous so the cache
        // write and the caller's draft teardown land in the same task.
        if (event.recurrence.kind === "series") {
          return projectSeriesMaterialization({
            base: event,
            ranges: cachedRanges(),
          }).then((projection) => {
            applyEventProjectionAcrossQueries(queryClient, projection, source);
          });
        }
        insertEventIntoQueries(queryClient, event, (entry) =>
          eventBelongsToEntry(event, entry, source),
        );
      },
    ),
  );

  const replaceMutation = useMutation(
    buildMutation<ReplaceVariables>(
      "replace",
      async (variables) => {
        const input = resolveRemoteReplaceSchedule(
          source,
          variables.id,
          variables.input,
          variables.seriesMasterSchedule,
        );
        const repositoryInput: ReplaceEventInput = {
          ...input,
          schedule:
            input.schedule ??
            (source === "local"
              ? findEventInCache(queryClient, variables.id, source)?.schedule
              : undefined),
        };
        const wrote = await writeAfterPreceding(
          variables.writeKey,
          // Must be the exact variables object mutate registered — a spread
          // clone cannot identify this mutation in the serialization queue.
          variables,
          precedingCreateOk,
          // Same wire-boundary strip as create, see its comment above.
          () => {
            const signal = claimCoalescedReplaceSignal(variables.writeKey);
            return repository
              .replace(
                variables.id,
                {
                  ...repositoryInput,
                  content: editableContent(repositoryInput.content),
                },
                signal,
              )
              .finally(() =>
                releaseCoalescedReplaceSignal(variables.writeKey, signal),
              );
          },
          // A promotion replays the saved occurrence mutation at a broader
          // scope. It must reach the repository even if a later narrow edit
          // shares its occurrence write key. Undo/redo restores must also
          // always persist — coalescing would drop the replay.
          {
            coalesce: !variables.originalOverride && !variables.input.restore,
          },
        );
        if (wrote && !variables.input.restore) {
          track("event_edited", {
            event_source: source,
            scope: variables.input.scope,
          });
        }
        return wrote ? completedEventWrite : skippedEventWrite;
      },
      ({ id, input, originalOverride }) => {
        const existing =
          originalOverride ??
          resolveRecurringReplaceTarget(
            (candidate) =>
              findEventInCache(queryClient, candidate, source) ?? undefined,
            (recurrenceId) =>
              findOccurrenceInCacheByRecurrenceId(
                queryClient,
                recurrenceId,
                source,
              ),
            id,
            input.scope,
          ) ??
          findEventInCache(queryClient, id, source);
        if (!existing) return;
        const edited = mergeReplaceInput(existing, input);
        const original = originalOverride ?? existing;
        const seriesId = seriesIdOf(original);

        // (Re)defining recurrence rules changes which instances exist, so
        // shifting cached instances isn't enough: expand the new rules into
        // optimistic occurrences, mirroring the server's materialization.
        // Scope "this" on an occurrence keeps its occurrence recurrence
        // server-side, so it stays on the plain upsert path below.
        if (
          edited.recurrence.kind === "series" &&
          (input.scope !== "this" || existing.recurrence.kind !== "occurrence")
        ) {
          const currentBase =
            existing.recurrence.kind === "series"
              ? existing
              : seriesId
                ? findEventInCache(queryClient, seriesId, source)
                : null;
          const rulesChanged =
            currentBase?.recurrence.kind !== "series" ||
            currentBase.recurrence.rules.join("\n") !==
              edited.recurrence.rules.join("\n");

          if (rulesChanged) {
            return projectSeriesRulesChange({
              scope: input.scope,
              edited,
              original,
              seriesId,
              seriesEvents: seriesId
                ? findSeriesEventsInCache(queryClient, seriesId, source)
                : [],
              ranges: cachedRanges(),
            }).then((projection) => {
              applyEventProjectionAcrossQueries(
                queryClient,
                projection,
                source,
              );
            });
          }
        }

        if (seriesId && input.scope !== "this") {
          applyEventProjectionAcrossQueries(
            queryClient,
            projectRecurringEdit({
              scope: input.scope,
              edited,
              original,
              seriesEvents: findSeriesEventsInCache(
                queryClient,
                seriesId,
                source,
              ),
              seriesMaster: findEventInCache(queryClient, seriesId, source),
            }),
            source,
          );
          return;
        }
        // Upsert (not patch) so an event edited/dragged into a currently-cached
        // range it wasn't previously a member of renders optimistically, and
        // one dragged out of a range is removed from it.
        upsertEventAcrossQueries(
          queryClient,
          edited,
          (entry) => eventBelongsToEntry(edited, entry, source),
          { source },
        );
      },
    ),
  );

  const deleteMutation = useMutation(
    buildMutation<DeleteVariables>(
      "delete",
      async (variables) => {
        const notifyGuests = variables.notifyGuests ?? [];
        let notifiedGuests: string[] = [];
        const wrote = await writeAfterPreceding(
          variables.writeKey,
          variables,
          (preceding) =>
            !variables.skipRepository && precedingCreateOk(preceding),
          async () => {
            const result = await repository.delete(
              variables.id,
              variables.scope,
              notifyGuests.length > 0 ? "all" : undefined,
            );
            notifiedGuests = result ? [result.notifiedGuest] : notifyGuests;
          },
        );
        if (wrote && !variables.skipRepository) {
          track("event_deleted", {
            event_source: source,
            scope: variables.scope,
          });
        }
        if (!wrote) return skippedEventWrite;
        return notifiedGuests.length > 0
          ? { ...completedEventWrite, notifiedGuests }
          : completedEventWrite;
      },
      ({ id, scope, originalOverride }) => {
        const existing =
          findEventInCache(queryClient, id, source) ?? originalOverride;
        const seriesId = seriesIdOf(originalOverride ?? existing);

        if (existing && seriesId && scope !== "this") {
          applyEventProjectionAcrossQueries(
            queryClient,
            projectRecurringDelete({
              scope,
              target: originalOverride ?? existing,
              seriesId,
              seriesEvents: findSeriesEventsInCache(
                queryClient,
                seriesId,
                source,
              ),
            }),
            source,
          );
          return;
        }
        removeEventFromQueries(queryClient, id, { source });
      },
    ),
  );

  // WP-08: answer an invitation. Goes straight to EventApi rather than the
  // repository — RSVP only exists for provider-backed events (the control is
  // hidden on local calendars), and it deliberately skips the read-only
  // target gate below: answering is allowed on viewer-access calendars
  // because it is not a calendar write. Rollback rides the shared snapshot
  // restore; the settle-time invalidation converges to the provider truth
  // (SSE eventsChanged lands on this same invalidation path).
  const rsvpMutation = useMutation(
    buildMutation<RsvpVariables>(
      "rsvp",
      (variables) => EventApi.rsvpEvent(variables.id, variables.input),
      ({ id, input, accountEmail }) => {
        const rewrite = (event: Event) =>
          rsvpEventContent(event, accountEmail, input.responseStatus);
        patchEventInQueries(queryClient, id, rewrite, { source });
        if (input.scope !== "all") return;
        // Series-wide answer: paint the master and every cached occurrence
        // too, so the user's dot doesn't flicker per-instance until settle.
        const existing = findEventInCache(queryClient, id, source);
        const parts = decodeOccurrenceId(id);
        const seriesId =
          seriesIdOf(existing) ??
          (parts ? EventIdSchema.parse(parts.eventId) : null);
        if (!seriesId) return;
        patchEventInQueries(queryClient, seriesId, rewrite, { source });
        for (const sibling of findSeriesEventsInCache(
          queryClient,
          seriesId,
          source,
        )) {
          patchEventInQueries(queryClient, sibling.id, rewrite, { source });
        }
      },
    ),
  );

  redispatch.current = {
    create: createMutation.mutate,
    replace: replaceMutation.mutate,
    delete: deleteMutation.mutate,
    rsvp: rsvpMutation.mutate,
  };

  // Undo snapshots are taken here at the `.mutate()` boundary: the cache
  // still holds the pre-mutation event. History is recorded only after the
  // write persists so a failed save cannot look undoable. Replays from
  // useUndoRedo set the restoring flag so they don't record themselves.
  return useMemo(
    () => ({
      create: (input: CreateEventInput, callbacks?: EventMutationCallbacks) => {
        if (blockAwaitingCheckoutEventWrite("create")) {
          return;
        }
        if (blockReconnectRequiredCalendar(input.calendarId)) {
          return;
        }
        const id = input.id ?? (createObjectIdString() as EventId);
        const finalInput = { ...input, id };
        const undoEntry = snapshotEventCreateHistory({
          event: optimisticEventFromCreate(finalInput),
        });
        // callbacks rides along in two places: inside the variables so
        // onMutate can run onOptimisticApplied in the same task as the cache
        // write, and as mutate options so onSuccess/onError still fire per
        // call (undo's restore toast depends on them).
        createMutation.mutate(
          {
            input: finalInput,
            writeKey: id,
            callbacks,
            undoEntry: undoEntryForWrite(undoEntry),
          },
          callbacks,
        );
      },
      replace: (
        payload: {
          id: EventId;
          input: ReplaceEventInput;
          scopeAsk?: RecurrenceScopeAskTiming;
        },
        callbacks?: EventMutationCallbacks,
      ): boolean => {
        if (blockAwaitingCheckoutEventWrite("replace")) {
          return false;
        }
        const original = findEventInCache(queryClient, payload.id, source);
        if (isTargetReadOnly(original)) {
          console.warn(
            `[useEventMutations] blocked replace on read-only event ${payload.id}`,
          );
          return false;
        }
        if (
          original?.providerManaged === true &&
          payload.input.schedule !== undefined &&
          !eventSchedulesEqual(original.schedule, payload.input.schedule)
        ) {
          showErrorToast(PROVIDER_MANAGED_SCHEDULE_TOAST);
          return false;
        }
        if (
          blockReconnectRequiredCalendar(
            payload.input.calendarId ?? original?.calendarId,
          )
        ) {
          return false;
        }
        const seriesMaster = resolveSeriesMasterSchedule(
          queryClient,
          source,
          payload.id,
          payload.input.scope,
        );
        if (!seriesMaster.ok) {
          showErrorToast(SERIES_BASE_MISSING_MESSAGE);
          return false;
        }
        const writeKey = seriesWriteKey(
          original,
          payload.input.scope,
          payload.id,
        );
        const opportunityId =
          isOccurrenceThisScopeAsk(original, payload.input.scope) &&
          payload.input.recurrence.kind === "preserve" &&
          payload.scopeAsk !== "skip" &&
          !isRecurrenceScopeEditAskDeclined(original.id)
            ? recurrenceScopeOpportunityActions.begin(
                {
                  kind: "replace",
                  original,
                  input: payload.input,
                  source,
                },
                { deferred: payload.scopeAsk === "deferred" },
              )
            : undefined;
        const undoEntry = original
          ? snapshotEventEditHistory({
              id: payload.id,
              after: mergeReplaceInput(original, payload.input),
              scope: payload.input.scope,
              queryClient,
              source,
            })
          : null;
        // callbacks rides in variables so onMutate can run onOptimisticApplied
        // in the same task as the cache write (same pattern as create above).
        replaceMutation.mutate(
          {
            ...payload,
            writeKey,
            opportunityId,
            callbacks,
            seriesMasterSchedule: seriesMaster.schedule,
            undoEntry: undoEntryForWrite(undoEntry),
          },
          callbacks,
        );
        return true;
      },
      delete: ({
        scopeAsk,
        ...payload
      }: {
        id: EventId;
        scope: RecurrenceScope;
        scopeAsk?: "skip";
      }) => {
        if (
          !isRestoringHistory() &&
          blockAwaitingCheckoutEventWrite("delete")
        ) {
          return;
        }
        const original = findEventInCache(queryClient, payload.id, source);
        if (!isRestoringHistory() && isTargetReadOnly(original)) {
          console.warn(
            `[useEventMutations] blocked delete on read-only event ${payload.id}`,
          );
          return;
        }
        if (
          !isRestoringHistory() &&
          blockReconnectRequiredCalendar(original?.calendarId)
        ) {
          return;
        }
        const opportunityId =
          scopeAsk !== "skip" &&
          isOccurrenceThisScopeAsk(original, payload.scope)
            ? recurrenceScopeOpportunityActions.begin({
                kind: "delete",
                original,
                source,
              })
            : undefined;
        const { existing, entry, deletedToast } = snapshotEventDeleteHistory({
          id: payload.id,
          scope: payload.scope,
          queryClient,
          source,
        });
        deleteMutation.mutate({
          ...payload,
          writeKey: seriesWriteKey(original, payload.scope, payload.id),
          skipRepository: !existing,
          // A restore-history replay never re-sends guest email.
          notifyGuests: isRestoringHistory() ? [] : guestsToNotify(original),
          opportunityId,
          undoEntry: undoEntryForWrite(entry),
          // The series ask already says "Deleted" and shares this toast's id,
          // so confirming here would replace its buttons mid-choice.
          deletedToast: opportunityId === undefined ? deletedToast : undefined,
        });
      },
      rsvp: ({ id, responseStatus, scope, accountEmail }: RsvpPayload) => {
        const original = findEventInCache(queryClient, id, source);
        // No isTargetReadOnly gate on purpose (finish line 5: RSVP works on
        // viewer-access calendars) — but a reconnect-required Google account
        // cannot deliver any command, so that block stays.
        if (blockReconnectRequiredCalendar(original?.calendarId)) {
          return;
        }
        // A series-wide answer serializes against the series id, same as a
        // scope-"all" replace.
        const writeKey =
          scope === "all" ? seriesWriteKey(original, "all", id) : id;
        const undoEntry = original
          ? snapshotRsvpHistory({
              id,
              original,
              responseStatus,
              scope,
              accountEmail,
            })
          : null;
        rsvpMutation.mutate({
          id,
          input: { responseStatus, scope },
          accountEmail,
          writeKey,
          undoEntry: undoEntryForWrite(undoEntry),
        });
      },
      promoteRecurring: (
        opportunity: RecurrenceScopeOpportunity,
        scope: RecurrenceScopePromotion,
      ) => {
        const writeAction =
          opportunity.kind === "replace" ? "replace" : "delete";
        if (blockAwaitingCheckoutEventWrite(writeAction)) {
          dismissRecurrenceScopeToast(opportunity.id);
          recurrenceScopeOpportunityActions.complete(opportunity.id);
          return;
        }
        const id = opportunity.original.id as EventId;
        if (opportunity.source !== source) {
          dismissRecurrenceScopeToast(opportunity.id);
          recurrenceScopeOpportunityActions.complete(opportunity.id);
          return;
        }
        const seriesMaster =
          opportunity.kind === "replace"
            ? resolveSeriesMasterSchedule(queryClient, source, id, scope)
            : NO_SERIES_MASTER_SCHEDULE;
        if (!seriesMaster.ok) {
          showErrorToast(SERIES_BASE_MISSING_MESSAGE);
          dismissRecurrenceScopeToast(opportunity.id);
          recurrenceScopeOpportunityActions.complete(opportunity.id);
          return;
        }
        // Broader recurring operations rewrite/split this series, so its
        // narrow client snapshots are no longer safe to replay. Keep history
        // for unrelated events the user changed while this toast was live.
        const seriesId = seriesIdOf(opportunity.original);
        if (seriesId) undoHistoryActions.discardSeries(seriesId);

        const onSuccess = () => {
          showRecurrenceScopeSuccessToast(opportunity, scope);
        };
        const onSettled = () => {
          recurrenceScopeOpportunityActions.complete(opportunity.id);
        };
        if (opportunity.kind === "replace") {
          replaceMutation.mutate(
            {
              id,
              input: { ...opportunity.input, scope },
              // Serialize behind the narrow write for this occurrence. The
              // optimistic projection still uses originalOverride so a
              // deleted/overridden cache entry cannot lose the promotion.
              writeKey: id,
              originalOverride: opportunity.original,
              seriesMasterSchedule: seriesMaster.schedule,
              undoEntry: UNRECORDED_HISTORY_ENTRY,
            },
            { onSuccess, onSettled },
          );
          return;
        }

        deleteMutation.mutate(
          {
            id,
            scope,
            writeKey: id,
            skipRepository: false,
            originalOverride: opportunity.original,
            notifyGuests: guestsToNotify(opportunity.original),
            undoEntry: UNRECORDED_HISTORY_ENTRY,
          },
          { onSuccess, onSettled },
        );
      },
    }),
    [
      queryClient,
      source,
      isTargetReadOnly,
      blockReconnectRequiredCalendar,
      guestsToNotify,
      createMutation.mutate,
      deleteMutation.mutate,
      replaceMutation.mutate,
      rsvpMutation.mutate,
    ],
  );
}
