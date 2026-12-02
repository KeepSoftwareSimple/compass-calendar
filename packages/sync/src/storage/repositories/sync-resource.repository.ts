import { type Collection, type Db, ObjectId } from "mongodb";
import { type SyncEventCalendarId } from "@core/types/sync/event.contracts";
import {
  type ConnectionId,
  type PrincipalId,
  type ProviderCalendarId,
  type ProviderKind,
  type TenantId,
} from "@core/types/sync/identity.contracts";
import { SYNC_TOKEN_UNSUPPORTED_FULL_SNAPSHOT_INTERVAL_MS } from "@sync/domain/sync-token-unsupported";
import { SYNC_COLLECTIONS } from "@sync/storage/collections";
import {
  CERTIFIED_HISTORY_COVERAGE_VERSION,
  type ResourceBootstrapState,
  SyncResourceReadSchema,
  type SyncResourceRecord,
  type SyncResourceUpsert,
  SyncResourceUpsertSchema,
} from "@sync/storage/contracts/sync-resource.contracts";

// Shared tail for the global sweep finders below: drop resources whose
// connection has no stored credential. Such a resource can never succeed no
// matter how many sweeps retry it — reconnect is what resumes it
// (registerConnection's own calendarListSync enqueue), not a sweep. Excluding
// at the query level, rather than relying on the lastAttemptAt rotation,
// matters because the rotation only helps AFTER a resource's first attempt:
// the whole never-attempted population (dead-credential resources alongside
// genuinely healthy new ones) ties at lastAttemptAt: null, and Mongo's
// tie-break across that tie is not random — it reproducibly favored the
// dead-credential cohort (2026-07-29: an isolated post-rotation-fix sweep
// batch still selected 100 resources with only 1 holding a credential).
//
// listExpiringSubscriptions uses the same lookup: a discarded (unusable)
// credential still leaves a live channel row, and enqueueing
// subscriptionMaintain just so dispatch can drop it was ~1,200 warnings a
// day (2026-09-14). A credential-less connection cannot renew a channel, so
// excluding at selection is the same evidence dispatch uses to drop.
const CREDENTIAL_LOOKUP_STAGES = [
  {
    $lookup: {
      from: SYNC_COLLECTIONS.credentials,
      localField: "connectionId",
      foreignField: "_id",
      as: "_credential",
    },
  },
  { $match: { "_credential.0": { $exists: true } } },
] as const;

type EventResourceFreshness = Pick<
  SyncResourceRecord,
  | "connectionId"
  | "activeGeneration"
  | "lastSuccessAt"
  | "cursorExpiredBackoffUntil"
  | "syncTokenUnsupportedAt"
  | "lastFullSnapshotAt"
>;

const CalendarListFreshnessSchema = SyncResourceReadSchema.pick({
  _id: true,
  lastFullListAt: true,
  lastReadFailureAt: true,
  lastAttemptAt: true,
});

export interface ListStaleEventsOptions {
  provider?: ProviderKind;
  excludeProviders?: readonly ProviderKind[];
}

// A resource still inside its cursor-expiry hold-off is skipped at selection:
// dispatch drops every incrementalPull for it until the hold-off ends, so
// enqueueing one only buys a job, a drop log, and an attempt stamp
// (2026-11-03: three prod calendars produced ~4.9k such drops a day). Once the
// hold-off lapses the resource is eligible again; it was not attempted in the
// meantime, so it sorts to the front of the next sweep.
function notHeldOffFilter(now: Date): Record<string, unknown> {
  const snapshotDueBefore = new Date(
    now.getTime() - SYNC_TOKEN_UNSUPPORTED_FULL_SNAPSHOT_INTERVAL_MS,
  );
  return {
    $and: [
      {
        $or: [
          { cursorExpiredBackoffUntil: null },
          { cursorExpiredBackoffUntil: { $lte: now } },
        ],
      },
      {
        $or: [
          { syncTokenUnsupportedAt: null },
          { lastFullSnapshotAt: null },
          { lastFullSnapshotAt: { $lte: snapshotDueBefore } },
        ],
      },
    ],
  };
}

// A calendarList whose discovery the provider durably refused (e.g. Google
// notACalendarUser) is re-tried by the background/foreground re-list paths at
// most this often. Reconnect and a manual Refresh still enqueue discovery
// immediately, and a successful pass clears the marker. Before this, the
// rediscovery sweep re-picked such a connection every ~2 minutes because a
// failed pass never advances lastFullListAt (2026-11-03: ~700 drops/day from
// one connection).
export const DURABLE_DISCOVERY_FAILURE_RETRY_MS = 6 * 60 * 60 * 1000;

/** True while a refused calendar-list discovery should not be re-listed. */
export function isCalendarListDiscoveryInBackoff(
  calendarList:
    | Pick<SyncResourceRecord, "lastReadFailureAt" | "lastAttemptAt">
    | null
    | undefined,
  now: Date,
): boolean {
  return (
    calendarList?.lastReadFailureAt != null &&
    calendarList.lastAttemptAt != null &&
    now.getTime() - calendarList.lastAttemptAt.getTime() <
      DURABLE_DISCOVERY_FAILURE_RETRY_MS
  );
}

/** Mongo complement of `isCalendarListDiscoveryInBackoff`. */
function notInDiscoveryBackoffFilter(now: Date): Record<string, unknown> {
  return {
    $or: [
      { lastReadFailureAt: null },
      { lastAttemptAt: null },
      {
        lastAttemptAt: {
          $lt: new Date(now.getTime() - DURABLE_DISCOVERY_FAILURE_RETRY_MS),
        },
      },
    ],
  };
}

// Inactive calendars are skipped at selection so a foreground tick or
// reconcile sweep never enqueues a pull that dispatch would drop. `$ne:
// false` still matches rows written before the field (treated as active)
// until startup backfill or the next discovery pass stamps them. False is
// the only value that excludes.
const ACTIVE_CALENDAR_FILTER = { calendarActive: { $ne: false } } as const;
// Equality match so sweep finders can use the credentialUsable-led indexes.
// Rows missing the field (pre-backfill) are excluded until startup backfill
// or a credential write stamps them.
const USABLE_CREDENTIAL_FILTER = { credentialUsable: true } as const;

function credentialFilterStages(
  options: ListStaleEventsOptions = {},
): Record<string, unknown>[] {
  const stages: Record<string, unknown>[] = [...CREDENTIAL_LOOKUP_STAGES];
  if (options.provider !== undefined) {
    stages.push({ $match: { "_credential.0.provider": options.provider } });
  } else if (options.excludeProviders && options.excludeProviders.length > 0) {
    stages.push({
      $match: {
        "_credential.0.provider": { $nin: [...options.excludeProviders] },
      },
    });
  }
  stages.push({ $project: { _credential: 0 } });
  return stages;
}

interface SubscriptionInput {
  subscriptionId: string;
  subscriptionResourceId: string;
  subscriptionToken: string;
  subscriptionExpiresAt: Date;
  // Set when opening the channel itself counted as the provider reaching the
  // push endpoint (see NotificationChannel.callbackVerified).
  pushLastReceivedAt?: Date;
}

// Repository for `sync_resources`. Each resource is created once per
// (connection, resourceKind, calendar) and then advanced as sync progresses.
// The incremental cursor is only moved after a whole batch succeeds; the page
// cursor holds mid-batch progress so an interrupted pull resumes rather than
// restarts.
export class SyncResourceRepository {
  private readonly collection: Collection<SyncResourceRecord>;

  constructor(db: Db) {
    this.collection = db.collection<SyncResourceRecord>(
      SYNC_COLLECTIONS.syncResources,
    );
  }

  async recordHistoryCoverage(
    resource: SyncResourceRecord,
    skipped: number,
    complete: boolean,
    now: Date,
  ) {
    await this.#patch(resource.tenantId, resource.principalId, resource._id, {
      historyCoverageVersion:
        complete && skipped === 0 ? CERTIFIED_HISTORY_COVERAGE_VERSION : 0,
      historySkipped: skipped,
      historyCheckedAt: now,
    });
  }

  // Owner-scoped single-document $set; every simple mutator below is one of
  // these with a different payload. Bumps updatedAt on every write.
  async #patch(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    fields: Partial<SyncResourceRecord>,
  ): Promise<void> {
    await this.collection.updateOne(
      { _id: id, tenantId, principalId },
      { $set: { ...fields, updatedAt: new Date() } },
    );
  }

  // Shared shape of the global sweep finders: match, drop credential-less
  // connections, sort deterministically, bound, parse.
  async #listForSweep(
    match: Record<string, unknown>,
    sort: Record<string, 1 | -1>,
    limit: number,
    credentialFilter: ListStaleEventsOptions = {},
  ): Promise<SyncResourceRecord[]> {
    const records = await this.collection
      .aggregate<SyncResourceRecord>([
        { $match: { ...USABLE_CREDENTIAL_FILTER, ...match } },
        ...credentialFilterStages(credentialFilter),
        { $sort: sort },
        { $limit: limit },
      ])
      .toArray();
    return records.map((r) => SyncResourceReadSchema.parse(r));
  }

  async ensure(input: SyncResourceUpsert): Promise<SyncResourceRecord> {
    const fields = SyncResourceUpsertSchema.parse(input);
    const now = new Date();

    const result = await this.collection.findOneAndUpdate(
      {
        connectionId: fields.connectionId,
        resourceKind: fields.resourceKind,
        calendarId: fields.calendarId,
      },
      {
        $setOnInsert: {
          _id: new ObjectId().toHexString(),
          tenantId: fields.tenantId,
          principalId: fields.principalId,
          syncCursor: null,
          pageCursor: null,
          importGeneration: 0,
          activeGeneration: 0,
          lastAttemptAt: null,
          lastSuccessAt: null,
          lastReadFailureAt: null,
          lastReadFailureDetail: null,
          watchUnsupportedAt: null,
          // Events resources are created for calendars discovery currently
          // lists as active; discovery stamps false if that later flips.
          calendarActive: true,
          credentialUsable: true,
          bootstrapState:
            fields.resourceKind === "events" ? "importing" : "ready",
          subscriptionId: null,
          subscriptionResourceId: null,
          subscriptionToken: null,
          subscriptionExpiresAt: null,
          changeNotifiedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (!result) throw new Error("Ensure did not return a sync resource");
    return SyncResourceReadSchema.parse(result);
  }

  async markAttempt(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, { lastAttemptAt: at });
  }

  // Stamp the calendarList full-enumeration clock the rediscovery sweep selects
  // on. Deliberately NOT folded into advanceCursor, which every resource kind
  // calls on any successful pass: the whole point of this field is that it
  // advances ONLY when a pass actually enumerated everything, so a flag
  // threaded through advanceCursor would be hardcoded false at every other call
  // site and one miswiring would silently restore the starvation bug.
  async markFullListCompleted(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, { lastFullListAt: at });
  }

  // Stamp the full-snapshot clock token-unsupported calendars use for spacing.
  async markFullSnapshotCompleted(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, { lastFullSnapshotAt: at });
  }

  // Save mid-batch page progress without moving the incremental cursor.
  async setPageCheckpoint(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    pageCursor: string,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, { pageCursor });
  }

  async setRepairCheckpoint(
    resource: SyncResourceRecord,
    repairPageCursor: string,
    repairSkipped: number,
  ): Promise<void> {
    await this.#patch(resource.tenantId, resource.principalId, resource._id, {
      repairPageCursor,
      repairSkipped,
    });
  }

  // Record a successful read pass. When `syncCursor` is a string, store it and
  // clear the mid-batch page checkpoint; when null, leave the stored cursor
  // alone (calendarList rediscovery may succeed without a next sync token and
  // intentionally full-list next pass). Either way clears any durable
  // read-failure marker so connection health stops reporting
  // delayed/providerErrors without an operator clearing anything by hand.
  async advanceCursor(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    syncCursor: string | null,
    succeededAt: Date,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      ...(syncCursor === null ? {} : { syncCursor, pageCursor: null }),
      lastSuccessAt: succeededAt,
      lastReadFailureAt: null,
      lastReadFailureDetail: null,
    });
  }

  // Count one cursor-expiry lap and hold the resource off until `until`.
  // $inc rather than a computed set so concurrent drains cannot lose a lap; a
  // row written before the field reads as 0 and increments from there.
  async recordCursorExpiry(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    until: Date,
  ): Promise<void> {
    await this.collection.updateOne(
      { _id: id, tenantId, principalId },
      {
        $inc: { cursorExpiredStreak: 1 },
        $set: { cursorExpiredBackoffUntil: until, updatedAt: new Date() },
      },
    );
  }

  // A pull actually applied changes through the stored cursor, so the cursor
  // works again: forget the streak. Deliberately NOT folded into advanceCursor,
  // which a repair also calls — a repair writing a fresh token is exactly the
  // lap we are counting, so clearing there would reset the streak every lap and
  // the hold-off could never widen.
  async clearCursorExpiry(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      cursorExpiredStreak: 0,
      cursorExpiredBackoffUntil: null,
    });
  }

  // Record that incremental sync tokens for this calendar never survive. Clears
  // cursor-expiry backoff because full snapshots replace the hot repair loop.
  async markSyncTokenUnsupported(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      syncTokenUnsupportedAt: at,
      cursorExpiredStreak: 0,
      cursorExpiredBackoffUntil: null,
    });
  }

  async clearSyncTokenUnsupported(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      syncTokenUnsupportedAt: null,
    });
  }

  // Give every sync-token-unsupported resource on a connection one token re-probe
  // per interval (see clearWatchUnsupportedByConnection).
  async clearSyncTokenUnsupportedByConnection(
    tenantId: TenantId,
    principalId: PrincipalId,
    connectionId: ConnectionId,
    olderThan: Date,
  ): Promise<void> {
    await this.collection.updateMany(
      {
        tenantId,
        principalId,
        connectionId,
        syncTokenUnsupportedAt: { $ne: null, $lt: olderThan },
      },
      { $set: { syncTokenUnsupportedAt: null, updatedAt: new Date() } },
    );
  }

  // Record that the provider DURABLY rejected reads for this resource (a 4xx
  // retrying cannot fix). The job that hit it is settled and removed rather than
  // left to burn its retry ladder, so this marker is the only evidence left —
  // connection health reads it, and a later successful pass clears it. Keeps the
  // first failure's timestamp on repeat failures so health can show how long the
  // calendar has been dead, but always refreshes the detail.
  async markReadFailure(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
    detail: string,
  ): Promise<void> {
    await this.collection.updateOne({ _id: id, tenantId, principalId }, [
      {
        $set: {
          // $ifNull keeps the FIRST failure's timestamp across repeats (a row
          // written before this field existed reads as null and takes `at`).
          lastReadFailureAt: { $ifNull: ["$lastReadFailureAt", at] },
          lastReadFailureDetail: detail,
          updatedAt: new Date(),
        },
      },
    ]);
  }

  // Record that the provider reported a change for this resource. Always
  // overwrites: the newest notification is the one a pull must observe, and the
  // pull's compare-and-clear below keys off exactly this value.
  async markChangeNotified(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
  ): Promise<void> {
    // pushLastReceivedAt is deliberately NOT cleared by the serving pull:
    // changeNotifiedAt answers "is a change still owed?", this answers "has
    // push delivery ever worked here?".
    await this.#patch(tenantId, principalId, id, {
      changeNotifiedAt: at,
      pushLastReceivedAt: at,
    });
  }

  // Record that the provider reached this push endpoint without implying a
  // calendar change (Google's post-watch `sync` handshake). Does not enqueue a
  // pull and does not touch changeNotifiedAt.
  async markPushReceived(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, { pushLastReceivedAt: at });
  }

  async markPushStampHealAttempted(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      pushStampHealAttemptedAt: at,
    });
  }

  // Clear the change marker a pull has now served, but only if it still holds
  // `expected` — the value read when that pull started. Returns false when the
  // marker moved mid-pull, meaning a notification arrived after the pull had
  // already read the provider and the caller must pull again.
  //
  // `expected` may be null (no pending change at pull start); a notification
  // landing during that pull still moves it off null and fails the match.
  // Matched-not-modified is the null -> null case, which is unchanged.
  async clearChangeNotifiedIfUnchanged(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    expected: Date | null,
  ): Promise<boolean> {
    const result = await this.collection.updateOne(
      { _id: id, tenantId, principalId, changeNotifiedAt: expected },
      { $set: { changeNotifiedAt: null, updatedAt: new Date() } },
    );
    return result.matchedCount === 1;
  }

  // Advance first-connection readiness only after the caller has completed a
  // durable boundary (initial import, watch setup, or the post-watch pull).
  async setBootstrapState(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    bootstrapState: ResourceBootstrapState,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, { bootstrapState });
  }

  async updateSubscription(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    subscription: SubscriptionInput,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      ...subscription,
      // A watch just succeeded, so any earlier unsupported verdict is stale
      // by definition.
      watchUnsupportedAt: null,
    });
  }

  // Record the provider's terminal refusal to open a push channel for this
  // resource (maintainSubscription's "unsupported" outcome). While set, the
  // pull path stops re-attempting a watch every cycle; cleared by the daily
  // calendar-list full pass (clearWatchUnsupportedByConnection) or by a
  // successful watch (updateSubscription).
  async markWatchUnsupported(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    at: Date,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, { watchUnsupportedAt: at });
  }

  // Give every unwatchable-marked resource on a connection one fresh watch
  // attempt — but only where the verdict is older than `olderThan`, so a
  // calendar gets at most one retry per that interval.
  //
  // The age gate makes the retry cadence a property of the VERDICT rather than
  // of however often full passes happen to run. It used to ride on the full
  // pass being daily, which stopped being true once a calendarList push also
  // forces one: without this, a user editing their calendar list N times a day
  // would burn N futile watch calls per unwatchable calendar, re-marked each
  // time — the pre-marker "one futile attempt per pull, forever" wart, back in
  // a new form.
  async clearWatchUnsupportedByConnection(
    tenantId: TenantId,
    principalId: PrincipalId,
    connectionId: ConnectionId,
    olderThan: Date,
  ): Promise<void> {
    await this.collection.updateMany(
      {
        tenantId,
        principalId,
        connectionId,
        watchUnsupportedAt: { $ne: null, $lt: olderThan },
      },
      { $set: { watchUnsupportedAt: null, updatedAt: new Date() } },
    );
  }

  async clearSubscription(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      subscriptionId: null,
      subscriptionResourceId: null,
      subscriptionToken: null,
      subscriptionExpiresAt: null,
    });
  }

  // Clear the local push-channel fields on every resource of the given
  // calendars that still holds one. Self-gating single round trip: the filter
  // matches nothing once cleared, which matters because the calendar-list
  // full pass re-reports hidden/deleted calendars as inactive every day, not
  // just on the pass where they transition.
  async clearSubscriptionsByCalendarIds(
    tenantId: TenantId,
    principalId: PrincipalId,
    calendarIds: readonly ProviderCalendarId[],
  ): Promise<void> {
    await this.collection.updateMany(
      {
        tenantId,
        principalId,
        calendarId: { $in: [...calendarIds] },
        subscriptionId: { $ne: null },
      },
      {
        $set: {
          subscriptionId: null,
          subscriptionResourceId: null,
          subscriptionToken: null,
          subscriptionExpiresAt: null,
          updatedAt: new Date(),
        },
      },
    );
  }

  // Mirror provider_calendars.active onto the events resources for these
  // calendars. Self-gating: rows already holding `active` are not rewritten,
  // so a daily full pass that re-reports the same hidden calendars costs a
  // no-op rather than a write per resource.
  async setCalendarActiveByCalendarIds(
    tenantId: TenantId,
    principalId: PrincipalId,
    calendarIds: readonly SyncEventCalendarId[],
    active: boolean,
  ): Promise<void> {
    await this.collection.updateMany(
      {
        tenantId,
        principalId,
        calendarId: { $in: [...calendarIds] },
        calendarActive: { $ne: active },
      },
      { $set: { calendarActive: active, updatedAt: new Date() } },
    );
  }

  // Find the resource a provider push channel belongs to. Keyed on the channel
  // (subscription) id alone — an inbound callback carries no tenant/principal,
  // and the channel id is unique — so authenticity is then checked against the
  // stored token by verifyNotification, not by this lookup.
  async findBySubscriptionId(
    subscriptionId: string,
  ): Promise<SyncResourceRecord | null> {
    const record = await this.collection.findOne({ subscriptionId });
    return record ? SyncResourceReadSchema.parse(record) : null;
  }

  // Begin a fresh import generation for a non-destructive repair. The old
  // generation's data stays queryable until the replacement completes.
  async startNewGeneration(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
  ): Promise<number> {
    const result = await this.collection.findOneAndUpdate(
      { _id: id, tenantId, principalId },
      {
        $inc: { importGeneration: 1 },
        $set: {
          updatedAt: new Date(),
          repairPageCursor: null,
          repairSkipped: 0,
        },
      },
      { returnDocument: "after" },
    );
    if (!result) throw new Error("startNewGeneration: resource not found");
    return SyncResourceReadSchema.parse(result).importGeneration;
  }

  // Serve reads from the generation a repair just finished building. The flip is
  // a single field update, so reads switch from the old generation to the new
  // one atomically; the old generation's rows are cleaned up afterward.
  async activateGeneration(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
    generation: number,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      activeGeneration: generation,
      repairPageCursor: null,
      repairSkipped: 0,
    });
  }

  // The active generation to read for each of the given event calendars. A
  // calendar with no events resource yet (a cloud-only calendar, or one not
  // imported) is absent from the result; callers read generation 0 for those.
  async activeGenerationByCalendar(
    tenantId: TenantId,
    principalId: PrincipalId,
    calendarIds: readonly SyncEventCalendarId[],
  ): Promise<Map<SyncEventCalendarId, number>> {
    const freshness = await this.listEventResourceFreshnessByCalendar(
      tenantId,
      principalId,
      calendarIds,
    );
    return new Map(
      [...freshness].map(([calendarId, r]) => [calendarId, r.activeGeneration]),
    );
  }

  // The events resources backing the given calendars, projected to what a busy /
  // availability query needs: the generation to read, the owning connection, and
  // the freshness watermark. A calendar with no events resource yet is simply
  // absent from the result (the caller reports it missing).
  async listEventResourceFreshnessByCalendar(
    tenantId: TenantId,
    principalId: PrincipalId,
    calendarIds: readonly SyncEventCalendarId[],
  ): Promise<Map<SyncEventCalendarId, EventResourceFreshness>> {
    const records = await this.collection
      .find({
        tenantId,
        principalId,
        resourceKind: "events",
        calendarId: { $in: [...calendarIds] },
      })
      .project<EventResourceFreshness & { calendarId: SyncEventCalendarId }>({
        calendarId: 1,
        connectionId: 1,
        activeGeneration: 1,
        lastSuccessAt: 1,
        cursorExpiredBackoffUntil: 1,
        syncTokenUnsupportedAt: 1,
        lastFullSnapshotAt: 1,
      })
      .toArray();
    return new Map(
      records.map((r) => [
        r.calendarId,
        {
          connectionId: r.connectionId,
          activeGeneration: r.activeGeneration,
          lastSuccessAt: r.lastSuccessAt,
          cursorExpiredBackoffUntil: r.cursorExpiredBackoffUntil ?? null,
          syncTokenUnsupportedAt: r.syncTokenUnsupportedAt ?? null,
          lastFullSnapshotAt: r.lastFullSnapshotAt ?? null,
        },
      ]),
    );
  }

  async findById(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
  ): Promise<SyncResourceRecord | null> {
    const record = await this.collection.findOne({
      _id: id,
      tenantId,
      principalId,
    });
    return record ? SyncResourceReadSchema.parse(record) : null;
  }

  async listByConnection(
    tenantId: TenantId,
    principalId: PrincipalId,
    connectionId: ConnectionId,
  ): Promise<SyncResourceRecord[]> {
    const records = await this.collection
      .find({ tenantId, principalId, connectionId })
      .toArray();
    return records.map((r) => SyncResourceReadSchema.parse(r));
  }

  // The foreground refresh needs one calendar-list record per connection,
  // even when the connection has many event resources.
  async findCalendarListFreshness(
    tenantId: TenantId,
    principalId: PrincipalId,
    connectionId: ConnectionId,
  ) {
    const record = await this.collection.findOne(
      { tenantId, principalId, connectionId, resourceKind: "calendarList" },
      {
        projection: {
          _id: 1,
          lastFullListAt: 1,
          lastReadFailureAt: 1,
          lastAttemptAt: 1,
        },
      },
    );
    return record ? CalendarListFreshnessSchema.parse(record) : null;
  }

  // Events resources owned by the signed principal — input for a user-
  // triggered refresh (enqueue one incrementalPull per resource). Bounded so a
  // pathological principal cannot enqueue an unbounded refresh burst.
  // Inactive calendars are excluded: a Refresh must not enqueue pulls that
  // dispatch would drop.
  async listEventsByPrincipal(
    tenantId: TenantId,
    principalId: PrincipalId,
    limit = 200,
  ): Promise<SyncResourceRecord[]> {
    const records = await this.collection
      .find({
        tenantId,
        principalId,
        resourceKind: "events",
        ...ACTIVE_CALENDAR_FILTER,
      })
      .limit(limit)
      .toArray();
    return records.map((r) => SyncResourceReadSchema.parse(r));
  }

  // Foreground freshness fallback: resources for one currently-connected
  // principal that have not even attempted a pull since `before`. Attempt
  // time, rather than success time, prevents a failing provider resource from
  // being boosted every cycle and bypassing its retry backoff.
  async listStaleEventsByPrincipal(
    tenantId: TenantId,
    principalId: PrincipalId,
    before: Date,
    limit = 200,
    now: Date = new Date(),
  ): Promise<SyncResourceRecord[]> {
    const records = await this.collection
      .find({
        tenantId,
        principalId,
        resourceKind: "events",
        bootstrapState: "ready",
        ...ACTIVE_CALENDAR_FILTER,
        $and: [
          {
            $or: [{ lastAttemptAt: { $lt: before } }, { lastAttemptAt: null }],
          },
          notHeldOffFilter(now),
        ],
      })
      .sort({ lastAttemptAt: 1 })
      .limit(limit)
      .toArray();
    return records.map((r) => SyncResourceReadSchema.parse(r));
  }

  // Events resources whose last successful sync is older than `before` (or which
  // never succeeded), oldest first, bounded. This is the reconcile sweep's input
  // — a missed-webhook fallback for connections that CAN still authenticate — so
  // it is a GLOBAL scan across owners, not owner-scoped: each returned resource
  // carries its own (tenantId, principalId) for the job the caller enqueues. A
  // never-synced resource (lastSuccessAt null) sorts first so bootstrapping a
  // new calendar is not starved by the stale ones. Uses the
  // resource_usable_last_success index. Inactive calendars are excluded via the
  // mirrored calendarActive field so this sweep never enqueues a pull that
  // dispatch would drop.
  async listStaleEvents(
    before: Date,
    limit: number,
    options: ListStaleEventsOptions = {},
    now: Date = new Date(),
  ): Promise<SyncResourceRecord[]> {
    // Round-robin by ATTEMPT, not success: never-attempted first (null sorts
    // lowest), then least-recently-attempted, so a resource that fails without
    // succeeding still rotates to the back after each try rather than
    // re-winning every sweep. The pull stamps lastAttemptAt before it can
    // fail, so this holds even on failure.
    return this.#listForSweep(
      {
        resourceKind: "events",
        ...ACTIVE_CALENDAR_FILTER,
        $and: [
          {
            $or: [{ lastSuccessAt: { $lt: before } }, { lastSuccessAt: null }],
          },
          notHeldOffFilter(now),
        ],
      },
      { lastAttemptAt: 1, lastSuccessAt: 1 },
      limit,
      options,
    );
  }

  // Events resources whose bootstrap chain has stalled: not yet "ready" and
  // untouched since `before`. This is the bootstrap-recovery sweep's input — the
  // self-heal for a lost chain link (a job dropped on a durable failure with no
  // followup, or any other way the importing -> watching -> catchingUp -> ready
  // handoff loses its thread without ever settling into a retryable state).
  // Ordinary in-progress bootstrapping resources are excluded by the `before`
  // cutoff itself: a resource whose chain is alive keeps advancing updatedAt on
  // every step, so only a genuinely stuck one goes quiet long enough to match.
  // Same GLOBAL scan + credential-exclusion shape as listStaleEvents, for the
  // same reason (2026-07-29 dead-credential tie-break bias) - uses the
  // resource_usable_bootstrap_stalled index.
  async listStalledBootstraps(
    before: Date,
    limit: number,
  ): Promise<SyncResourceRecord[]> {
    return this.#listForSweep(
      {
        resourceKind: "events",
        bootstrapState: { $ne: "ready" },
        updatedAt: { $lt: before },
      },
      { updatedAt: 1 },
      limit,
    );
  }

  // Resources whose push subscription expires before `before` (soonest
  // first, bounded). Events channels and the connection's calendar-list
  // channel share this sweep. Only resources that ALREADY hold a channel are
  // returned; a resource with no subscription is bootstrapped by the import
  // (events) or calendarListSync (calendar list) followup, not here.
  // Connections whose credential has been discarded (unusable) are excluded
  // at selection — the same evidence dispatch uses to drop — so a live
  // channel on a revoked grant is not re-enqueued every sweep.
  async listExpiringSubscriptions(
    before: Date,
    limit: number,
  ): Promise<SyncResourceRecord[]> {
    return this.#listForSweep(
      {
        resourceKind: { $in: ["events", "calendarList"] },
        subscriptionId: { $ne: null },
        subscriptionExpiresAt: { $lt: before },
      },
      { subscriptionExpiresAt: 1 },
      limit,
    );
  }

  // Live events push channels that have never recorded a received notification
  // (pushLastReceivedAt). Used by the push-stamp heal sweep to re-watch legacy
  // Google channels opened before #4442 stamped the initial `sync` handshake,
  // without waiting for natural expiry. `healAttemptedBefore` is the cooldown
  // cutoff: only rows with no prior heal attempt, or one older than the window,
  // are returned. `now` defines "live" (subscriptionExpiresAt >= now), matching
  // the push-delivery health gauge's neverNotified population.
  async listLiveSubscriptionsMissingPushReceipt(
    now: Date,
    healAttemptedBefore: Date,
    limit: number,
    options: Pick<ListStaleEventsOptions, "provider">,
  ): Promise<SyncResourceRecord[]> {
    return this.#listForSweep(
      {
        ...ACTIVE_CALENDAR_FILTER,
        resourceKind: "events",
        subscriptionId: { $ne: null },
        subscriptionExpiresAt: { $gte: now },
        pushLastReceivedAt: null,
        $or: [
          { pushStampHealAttemptedAt: null },
          { pushStampHealAttemptedAt: { $lt: healAttemptedBefore } },
        ],
      },
      { pushStampHealAttemptedAt: 1, subscriptionExpiresAt: 1 },
      limit,
      options,
    );
  }

  // calendarList resources whose last FULL enumeration is older than `before`
  // (or which never had one), rotated oldest-attempt-first, bounded. This is the
  // calendar-list rediscovery sweep's input — the periodic re-run that catches a
  // calendar deleted, hidden, or unshared at the provider, since calendarListSync
  // otherwise only ever runs once, at connect.
  //
  // Selects on lastFullListAt, NOT lastSuccessAt: incremental passes stamp
  // lastSuccessAt too, and an active user's focus refreshes kept it perpetually
  // under the threshold, so they never became eligible and never got the full
  // pass (2026-08-27 — see the field's comment).
  //
  // lastAttemptAt stays the PRIMARY sort key even though the filter moved.
  // syncCalendarList stamps it before the token fetch can fail, so a connection
  // whose full pass always throws rotates to the back after one attempt.
  // Sorting on lastFullListAt first would leave such a row at null, re-winning
  // the front of every cycle forever — the 2026-07-29 dead-credential tie-break
  // bias in a new field.
  //
  // Same GLOBAL scan + credential-exclusion shape as listStaleEvents. Uses the
  // resource_usable_last_attempt index for the sort's lead keys; lastFullListAt
  // is also index-served via resource_usable_last_full_list on the leading
  // $match (before the credential lookup safety net).
  async listStaleCalendarLists(
    before: Date,
    limit: number,
    now: Date = new Date(),
  ): Promise<SyncResourceRecord[]> {
    return this.#listForSweep(
      {
        resourceKind: "calendarList",
        $and: [
          {
            $or: [
              { lastFullListAt: { $lt: before } },
              { lastFullListAt: null },
            ],
          },
          notInDiscoveryBackoffFilter(now),
        ],
      },
      { lastAttemptAt: 1, lastFullListAt: 1 },
      limit,
    );
  }

  // Clear the calendarList resource's incremental cursor so the next
  // calendarListSync pass — whichever job runs it, sweep-enqueued or otherwise
  // — goes full rather than incremental (syncCalendarList treats a null cursor
  // as `fullList`). Two callers: the rediscovery sweep, and the calendarList
  // push route (a notification means the list genuinely changed, so that pass
  // should re-enumerate rather than trust incremental).
  //
  // Deliberately leaves the timing fields untouched: lastFullListAt is the
  // staleness key the rediscovery sweep selects on, and stamping it here — before
  // the pass it merely SCHEDULED has actually run — would mark the resource
  // satisfied for a day on the strength of an intention.
  async clearSyncCursor(
    tenantId: TenantId,
    principalId: PrincipalId,
    id: string,
  ): Promise<void> {
    await this.#patch(tenantId, principalId, id, {
      syncCursor: null,
      pageCursor: null,
    });
  }

  // Hard-delete every sync resource for one connection (post-disconnect retention).
  async deleteByConnection(
    tenantId: TenantId,
    principalId: PrincipalId,
    connectionId: ConnectionId,
  ): Promise<number> {
    const result = await this.collection.deleteMany({
      tenantId,
      principalId,
      connectionId,
    });
    return result.deletedCount;
  }

  // Hard-delete every sync resource for a principal (account deletion).
  async deleteByPrincipal(
    tenantId: TenantId,
    principalId: PrincipalId,
  ): Promise<number> {
    const result = await this.collection.deleteMany({ tenantId, principalId });
    return result.deletedCount;
  }
}
