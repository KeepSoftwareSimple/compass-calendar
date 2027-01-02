import { type Request, type Response } from "express";
import { type SessionRequest } from "supertokens-node/framework/express";
import { type z } from "zod/v4";
import { Status } from "@core/errors/status.codes";
import {
  eventTitleSearchWindow,
  searchEventsByTitle,
} from "@core/event/search-events-by-title";
import { Logger } from "@core/logger/winston.logger";
import { DateTimeSchema } from "@core/types/domain-primitives";
import { type Event } from "@core/types/event.contracts";
import {
  type CreateEventInput,
  CreateEventInputSchema,
  type DeleteEventInput,
  DeleteEventInputSchema,
  type DeleteEventResponse,
  type EventListQuery,
  EventListQuerySchema,
  type ReplaceEventInput,
  ReplaceEventInputSchema,
  type RsvpEventInput,
  RsvpEventInputSchema,
} from "@core/types/event-command.contracts";
import {
  EventHistoryQuerySchema,
  type EventHistoryResponseSchema,
} from "@core/types/event-history.contracts";
import {
  type EventInstanceListQuery,
  type SyncEventCalendarId,
  SyncEventCalendarIdSchema,
} from "@core/types/sync/event.contracts";
import { type ReflectionWindow } from "@core/types/sync/reflection.contracts";
import dayjs from "@core/util/date/dayjs";
import { composeOccurrenceIdFromSchedule } from "@core/util/occurrence-id";
import publicBookingService from "@backend/booking/services/public-booking.service";
import calendarService from "@backend/calendar/services/calendar.service";
import { parseCommaSeparatedQueryParam } from "@backend/common/helpers/query-param";
import { assertCloudMutationsAllowed } from "@backend/common/services/sync-service/cloud-mutation-mode";
import {
  toCreateSubmitRequest,
  toDeleteSubmitRequest,
  toReplaceSubmitRequests,
  toRsvpSubmitRequest,
} from "@backend/common/services/sync-service/event-command.translation";
import { syncEventInstanceToBrowser } from "@backend/common/services/sync-service/event-list.translation";
import { runWithListEventsLimit } from "@backend/common/services/sync-service/list-events-concurrency";
import { submitCommandOrThrow } from "@backend/common/services/sync-service/submit-command-or-throw";
import { toSyncPrincipal } from "@backend/common/services/sync-service/sync-principal";
import { logLevelForSyncClientError } from "@backend/common/services/sync-service/sync-proxy-error";
import {
  type SyncClientError,
  type SyncServiceClient,
} from "@backend/common/services/sync-service/sync-service.client";
import { getSyncServiceClient } from "@backend/common/services/sync-service/sync-service.factory";
import {
  EventMutationException,
  eventMutationError,
  toEventMutationError,
} from "@backend/event/event.error";
import { resolveProviderForCalendarId } from "@backend/event/resolve-mutation-provider";
import eventService from "@backend/event/services/event.service";
import { UNKNOWN_CALENDAR_ID } from "@backend/servers/sse/sync-invalidation.to-server-message";

const logger = Logger("app:event.controller");

// Every handler in this controller answers through `send`, which writes the
// response directly and never reaches the global error handler — so unlike
// the proxy routes (unwrap-sync-result), nothing downstream logs the
// exception. This is the only place an event read OR write failure can be
// recorded, and PostHogExceptionTransport only listens at `error`, so a
// defect logged any quieter is never captured: that is how the 2026-08-25
// >20-calendar outage ran for a day with no error-tracking issue.
//
// Below 500 stays unlogged. A missing event, invalid input, a read-only
// calendar or revoked Google grant is a normal outcome of a user action, not
// a defect, and filing those as exceptions would bury the real ones.
// Exported for tests: the level decision is the part worth pinning, and the
// module-level `logger` cannot be spied on from a test (Logger() builds a new
// winston instance per call).
export const logLevelForEventFailure = (
  status: Status,
  syncError?: SyncClientError,
): "warn" | "error" | undefined => {
  if (status < Status.INTERNAL_SERVER) return undefined;
  // Prefer the Sync failure kind when there is one: the read path answers
  // every kind with PROVIDER_FAILURE (502), so its status cannot distinguish
  // a Sync restart from a defect. Mutations already split 503/502 by kind
  // (throwSyncCommandSubmitFailure), so status alone is right for them.
  if (syncError) return logLevelForSyncClientError(syncError.kind);
  return status === Status.SERVICE_UNAVAILABLE ? "warn" : "error";
};

// The Sync-failure context appended to the logged message, never to `body`.
// The correlation id goes here rather than into `body.message`: PostHog groups
// issues by the message, so a per-request id in it would split one defect into
// an issue per occurrence.
//
// `detail` is the log-safe SyncClientError.detail: the failing Zod field paths
// with their issue code, the body's top-level keys, and the content-type —
// field names and codes only, never a field value. Without it an
// `invalidResponse` reports only that the contract broke, not which field
// broke it, which is how issue #2901 stayed undiagnosable through seven
// occurrences. `unwrap-sync-result` already appends it on the proxy routes;
// this is the same line for the event routes, which reach neither
// `unwrapSyncResult` nor `throwSyncProxyFailure`.
//
// Exported for tests, for the same reason logLevelForEventFailure is: the
// module-level `logger` cannot be spied on.
export const syncFailureLogContext = (syncError?: SyncClientError): string => {
  if (!syncError) return "";
  return (
    ` (${syncError.kind}) [status=${syncError.status}] ` +
    `[correlationId=${syncError.correlationId}]` +
    (syncError.detail ? ` ${syncError.detail}` : "")
  );
};

const providerFailureMessage = (
  action: string,
  error: SyncClientError,
): string => {
  const base = `Failed to ${action} from sync (${error.kind})`;
  return error.detail ? `${base}: ${error.detail}` : base;
};

const send = (res: Response, e: unknown) => {
  const { status, body } = toEventMutationError(e);
  const syncError =
    e instanceof EventMutationException ? e.syncError : undefined;
  const level = logLevelForEventFailure(status, syncError);

  if (level) {
    logger[level](
      `${body.code}: ${body.message}${syncFailureLogContext(syncError)}`,
    );
  }

  res.status(status).json(body);
};

const parseListQuery = (query: Request["query"]): EventListQuery => {
  const calendarIds = parseCommaSeparatedQueryParam(query["calendarIds"]);
  const q = typeof query["q"] === "string" ? query["q"] : undefined;
  const searchWindow = q !== undefined ? eventTitleSearchWindow() : undefined;

  return EventListQuerySchema.parse({
    kind: "range",
    start: searchWindow?.start ?? query["start"],
    end: searchWindow?.end ?? query["end"],
    ...(calendarIds !== undefined ? { calendarIds } : {}),
    ...(q !== undefined ? { q } : {}),
  });
};

// Resolve every calendar the principal owns under sync delegation: provider
// calendars from sync, plus the Compass-native local calendar (local-first
// events are keyed by its legacy CalendarId). When the client passes
// `calendarIds`, intersect with owned ids so hidden calendars are never
// drained (and unowned ids cannot be probed). Empty means the user has
// nothing to read yet; return [] rather than calling sync with an invalid
// empty calendarIds. Scoped to ACTIVE calendars only: a calendar the provider
// no longer lists must never be read from (nor silently included when the
// client sends no calendarIds at all, which happens while the browser's own
// calendar list is still loading).
//
// Call once per request and reuse the ids across event pages. listCalendars
// is an upstream hop; repeating it per page would double the round trips
// the drain already pays sequentially.
const resolveSyncCalendarIds = async (
  client: SyncServiceClient,
  userId: string,
  requestedIds?: readonly string[],
  readableOnly = false,
): Promise<SyncEventCalendarId[]> => {
  const principal = toSyncPrincipal(userId);
  const [calendarsResult, localCalendar] = await Promise.all([
    client.listCalendars(principal, { activeOnly: true }),
    calendarService.getLocalCalendar(userId),
  ]);

  if (!calendarsResult.ok) {
    throw eventMutationError(
      "PROVIDER_FAILURE",
      providerFailureMessage("list calendars", calendarsResult.error),
      calendarsResult.error,
    );
  }

  const ids: SyncEventCalendarId[] = [
    ...calendarsResult.value.calendars
      .filter(
        (calendar) => !readableOnly || calendar.capabilities.canReadEvents,
      )
      .map((calendar) => calendar.id),
  ];
  if (localCalendar) {
    ids.push(SyncEventCalendarIdSchema.parse(localCalendar._id.toHexString()));
  }

  if (requestedIds === undefined) {
    return ids;
  }

  const owned = new Set(ids);
  return requestedIds
    .filter((id) => owned.has(id as SyncEventCalendarId))
    .map((id) => SyncEventCalendarIdSchema.parse(id));
};

const MS_PER_DAY = 86_400_000;
const SYNC_FULL_EVENTS_PAGE_LIMIT_MAX = 500;
// Personal calendars rarely exceed this many timed events in a day. Day
// view (and other short windows) request a first page this size instead of
// Sync's 500-row default so the typical read is one small page; busy
// windows still drain via nextCursor.
const SYNC_FULL_EVENTS_PAGE_LIMIT_PER_DAY = 50;

const pageLimitForRange = (start: string, end: string): number => {
  const days = (Date.parse(end) - Date.parse(start)) / MS_PER_DAY;
  const estimated = Math.ceil(
    Math.max(days, 1) * SYNC_FULL_EVENTS_PAGE_LIMIT_PER_DAY,
  );
  return Math.min(SYNC_FULL_EVENTS_PAGE_LIMIT_MAX, Math.max(1, estimated));
};

// Drain every page of full-fidelity instances for the range. Sync pages at
// most 500; legacy readAll was unbounded within the view window, so we follow
// nextCursor until exhausted. Horizon note: sync clamps 12mo past / 18mo
// future — the browser only views inside that window. `calendarIds` is
// resolved once by the caller and reused on every page.
const listAllFullEvents = async (
  client: SyncServiceClient,
  userId: string,
  query: EventListQuery,
  calendarIds: readonly SyncEventCalendarId[],
) => {
  const principal = toSyncPrincipal(userId);
  const instances = [];
  let cursor: string | undefined;
  const limit = pageLimitForRange(query.start, query.end);

  for (;;) {
    const pageQuery: EventInstanceListQuery = {
      calendarIds,
      start: query.start,
      end: query.end,
      limit,
      ...(cursor !== undefined ? { cursor } : {}),
    };
    const result = await runWithListEventsLimit(() =>
      client.listFullEvents(principal, pageQuery),
    );
    if (!result.ok) {
      throw eventMutationError(
        "PROVIDER_FAILURE",
        providerFailureMessage("list events", result.error),
        result.error,
      );
    }
    instances.push(...result.value.instances);
    if (result.value.nextCursor === null) break;
    cursor = result.value.nextCursor;
  }

  return instances;
};

// GET /api/event when event routing delegates to sync: fetch full-fidelity
// instances from sync and translate to the browser Event contract.
// Fail-closed — a sync outage surfaces as an error rather than silently
// falling back to legacy (which would show a different, stale store).
const readAllFromSync = async (userId: string, query: EventListQuery) => {
  const client = getSyncServiceClient();
  const calendarIds = await resolveSyncCalendarIds(
    client,
    userId,
    query.calendarIds,
  );
  if (calendarIds.length === 0) return [];

  const instances = await listAllFullEvents(client, userId, query, calendarIds);
  return instances.map(syncEventInstanceToBrowser);
};

// Gate for guest-list edits (`content.attendees` present): only a writable
// calendar that can invite attendees can deliver a guest list, so anything
// else — the Compass local calendar, a read-only calendar, an unknown id —
// is a typed refusal BEFORE any command is submitted. Reuses the same sync
// calendar lookup the read path performs (active calendars only; the local
// calendar is never in sync's list, so it fails the membership check by
// construction).
//
// `calendarId` is the create path's exact target. A replace carries no
// calendarId (cross-calendar moves are rejected before this), so the check
// degrades to "the principal has at least one writable calendar that can
// invite attendees": the browser only offers the editor on the event's own
// writable inviting calendar (WP-04) and sync's organizer guard refuses
// per-event misuse, so this coarser backstop is about local-only/read-only
// accounts, not routing.
const assertAttendeesSupported = async (
  client: SyncServiceClient,
  userId: string,
  calendarId?: string,
) => {
  const result = await client.listCalendars(toSyncPrincipal(userId), {
    activeOnly: true,
  });
  if (!result.ok) {
    throw eventMutationError(
      "PROVIDER_FAILURE",
      `Failed to list calendars from sync (${result.error.kind})`,
      result.error,
    );
  }

  const supported = result.value.calendars.some(
    (calendar) =>
      calendar.capabilities.canWriteEvents &&
      calendar.capabilities.canInviteAttendees &&
      (calendarId === undefined || calendar.id === calendarId),
  );
  if (!supported) {
    throw eventMutationError(
      "ATTENDEES_UNSUPPORTED",
      "Guests can only be added to events on a writable calendar that can invite attendees",
    );
  }
};

// The create response is assembled from the input before the command runs,
// so it can never carry fields the provider mints (the Meet URL). When the
// browser asked for a conference link, re-read the stored event so the
// response includes it and the browser can offer "copy link" right away.
// Deliberately the simple path: one extra range read on this one calendar,
// only for link requests, instead of teaching the sync command response to
// carry the event. Sync stores `content.conference` before it confirms the
// command, so the read sees the link. Singles and series-master rows keep
// the real eventId (syncEventInstanceToBrowser); a miss or a read failure
// falls back to the pre-submit event because the create already succeeded.
const ONE_MINUTE_MS = 60_000;
const rereadCreatedEvent = async (
  client: SyncServiceClient,
  userId: string,
  input: CreateEventInput,
  eventId: string,
): Promise<Event | null> => {
  const { schedule } = input;
  // Sync rejects an empty range while a timed schedule may have zero
  // duration; widen the end by a minute in that case.
  const window: Pick<EventListQuery, "start" | "end"> =
    schedule.kind === "timed"
      ? {
          start: schedule.start,
          end:
            Date.parse(schedule.end) > Date.parse(schedule.start)
              ? schedule.end
              : DateTimeSchema.parse(
                  new Date(
                    Date.parse(schedule.start) + ONE_MINUTE_MS,
                  ).toISOString(),
                ),
        }
      : {
          start: DateTimeSchema.parse(`${schedule.start}T00:00:00.000Z`),
          end: DateTimeSchema.parse(`${schedule.end}T00:00:00.000Z`),
        };
  try {
    const instances = await listAllFullEvents(
      client,
      userId,
      { kind: "range", ...window },
      [input.calendarId],
    );
    const created = instances.find(
      (instance) =>
        instance.eventId === eventId &&
        instance.recurrence.kind !== "occurrence",
    );
    return created ? syncEventInstanceToBrowser(created) : null;
  } catch (error) {
    logger.warn("Created event re-read failed; answering without the link", {
      eventId,
      error,
    });
    return null;
  }
};

const createFromSync = async (userId: string, input: CreateEventInput) => {
  const client = getSyncServiceClient();
  if (input.content.attendees !== undefined) {
    await assertAttendeesSupported(client, userId, input.calendarId);
  }
  const { request, responseEvent } = toCreateSubmitRequest(input);
  const provider = await resolveProviderForCalendarId(
    client,
    userId,
    input.calendarId,
  );
  await submitCommandOrThrow(client, userId, request, { provider });
  if (!input.createConference) return responseEvent;
  return (
    (await rereadCreatedEvent(client, userId, input, responseEvent.id)) ??
    responseEvent
  );
};

const replaceFromSync = async (
  userId: string,
  eventId: string,
  input: ReplaceEventInput,
) => {
  // toReplaceSubmitRequests builds an update command, plus a move command
  // when calendarId is present — but Sync unconditionally fails every move
  // command (no executor exists). Submitting them in sequence would apply
  // the update, THEN throw on the move: a partial write the caller sees as a
  // single failed request, and a naive retry re-runs the same broken pair.
  // Reject up front, before anything is submitted.
  if (input.calendarId !== undefined) {
    throw eventMutationError(
      "MOVE_UNSUPPORTED",
      "Moving an event to a different calendar is not supported yet",
    );
  }

  const client = getSyncServiceClient();
  if (input.content.attendees !== undefined) {
    await assertAttendeesSupported(client, userId);
  }
  const { requests, responseEvent } = toReplaceSubmitRequests(eventId, input);
  const provider =
    responseEvent.calendarId !== UNKNOWN_CALENDAR_ID
      ? await resolveProviderForCalendarId(
          client,
          userId,
          responseEvent.calendarId,
        )
      : undefined;
  for (const request of requests) {
    await submitCommandOrThrow(client, userId, request, { provider });
  }
  return responseEvent;
};

// RSVP: answer an invitation on the addressed event (or its whole series).
// Deliberately NO assertAttendeesSupported gate: an RSVP rewrites only the
// caller's own attendee entry and is legitimate on a viewer-access (read-only)
// calendar — it is not a calendar write. Sync's own guards (self must be in
// the attendee list, connection resolvable) are the enforcement; they answer
// with a typed unsupportedCapability that maps to UNSUPPORTED_OPERATION here.
const rsvpFromSync = async (
  userId: string,
  eventId: string,
  input: RsvpEventInput,
) => {
  const client = getSyncServiceClient();
  const request = toRsvpSubmitRequest(eventId, input);
  await submitCommandOrThrow(client, userId, request);
};

const deleteFromSync = async (
  userId: string,
  eventId: string,
  input: DeleteEventInput,
) => {
  const client = getSyncServiceClient();
  const request = toDeleteSubmitRequest(eventId, input);
  await submitCommandOrThrow(client, userId, request);
};

class EventController {
  readAll = async (req: SessionRequest, res: Response) => {
    try {
      const userId = req.session?.getUserId() as string;
      const query = parseListQuery(req.query);
      const listed = await readAllFromSync(userId, query);
      const events =
        query.q !== undefined ? searchEventsByTitle(listed, query.q) : listed;

      res.status(Status.OK).json({ events });
    } catch (e) {
      send(res, e);
    }
  };

  readHistoryWeek = async (req: SessionRequest, res: Response) => {
    try {
      const userId = req.session?.getUserId() as string;
      const query = EventHistoryQuerySchema.parse(req.body);
      const client = getSyncServiceClient();
      const calendarIds = await resolveSyncCalendarIds(
        client,
        userId,
        [...new Set(query.calendarIds)],
        true,
      );
      const principal = toSyncPrincipal(userId);
      const start = dayjs.tz(query.date, query.timeZone).startOf("day");
      const end = start.add(7, "day").startOf("day");
      const window: ReflectionWindow = {
        key: query.date,
        start: start.toISOString(),
        end: end.toISOString(),
        startDate: query.date,
        endDate: end.format("YYYY-MM-DD"),
      };
      const response: z.output<typeof EventHistoryResponseSchema> = {
        events: [],
        historyComplete: true,
      };
      const seen = new Set<string>();
      // The archive calculates recurrence instances on demand for this week.
      // Limit concurrent reads alongside the normal windowed event queries.
      for (let offset = 0; offset < calendarIds.length; offset += 200) {
        let cursor: string | undefined;
        do {
          const result = await runWithListEventsLimit(async () => {
            if (res.destroyed) return;
            return client.readReflection(principal, {
              calendarIds: calendarIds.slice(offset, offset + 200),
              selfEmails: [],
              windows: [window],
              ...(cursor ? { cursor } : {}),
            });
          });
          if (!result || res.destroyed) return;
          if (!result.ok) {
            throw eventMutationError(
              "PROVIDER_FAILURE",
              providerFailureMessage("read event history", result.error),
              result.error,
            );
          }
          const page = result.value;
          response.historyComplete &&= page.historyComplete && !page.truncated;
          for (const event of page.events) {
            const id =
              event.browserId ??
              (event.recurring && !event.seriesId
                ? composeOccurrenceIdFromSchedule(event.eventId, event.schedule)
                : event.eventId);
            if (seen.has(id)) continue;
            seen.add(id);
            response.events.push({
              id,
              title: event.title,
              schedule: event.schedule,
            });
          }
          if (page.nextCursor !== null && page.nextCursor <= (cursor ?? "")) {
            throw eventMutationError(
              "PROVIDER_FAILURE",
              "Event history cursor did not advance",
            );
          }
          cursor = page.nextCursor ?? undefined;
        } while (cursor);
      }
      res.status(Status.OK).json(response);
    } catch (e) {
      if (!res.destroyed) send(res, e);
    }
  };

  create = async (req: SessionRequest, res: Response) => {
    try {
      assertCloudMutationsAllowed();
      const userId = req.session?.getUserId() as string;
      const input = CreateEventInputSchema.parse(req.body);
      const event = await createFromSync(userId, input);

      res.status(Status.OK).json({ event });
    } catch (e) {
      send(res, e);
    }
  };

  replace = async (req: SessionRequest, res: Response) => {
    try {
      assertCloudMutationsAllowed();
      const userId = req.session?.getUserId() as string;
      const eventId = req.params["id"] as string;
      const input = ReplaceEventInputSchema.parse(req.body);
      const event = await replaceFromSync(userId, eventId, input);

      res.status(Status.OK).json({ event });
    } catch (e) {
      send(res, e);
    }
  };

  // POST /api/event/:id/rsvp — auth/maintenance parity with the
  // other event writes above, minus any calendar-writability gate (finish
  // line 5: RSVP is allowed on viewer-access calendars). The sync command
  // result carries no event content and the sync client has no event-by-id
  // lookup, so the response is 204: the web is optimistic and settles the
  // provider-confirmed list via SSE, the same way it discards the
  // synthesized bodies of create/replace.
  rsvp = async (req: SessionRequest, res: Response) => {
    try {
      assertCloudMutationsAllowed();
      const userId = req.session?.getUserId() as string;
      const eventId = req.params["id"] as string;
      // Strict parse: an invalid responseStatus (incl. "needsAction" — a user
      // answers, they don't un-answer) or scope is a 400 INVALID_INPUT with
      // no sync call.
      const input = RsvpEventInputSchema.parse(req.body);
      await rsvpFromSync(userId, eventId, input);

      res.status(Status.NO_CONTENT).send();
    } catch (e) {
      send(res, e);
    }
  };

  delete = async (req: SessionRequest, res: Response) => {
    try {
      assertCloudMutationsAllowed();
      const userId = req.session?.getUserId() as string;
      const eventId = req.params["id"] as string;
      const scopeParam = req.query["scope"];
      // DELETE has no body, so the save-time invitation choice (whether
      // Google emails attendees the cancellation) rides the query string.
      // Absent keeps the pre-attendee default of notifying no one.
      const invitationParam = req.query["invitation"];
      const input = DeleteEventInputSchema.parse({
        scope: typeof scopeParam === "string" ? scopeParam : "this",
        ...(typeof invitationParam === "string"
          ? { invitation: invitationParam }
          : {}),
      });

      // Booking reservations link to single events only; series deletes are
      // out of scope and Google-direct deletes are never observed here. A
      // booked meeting always emails the guest the cancellation, so neither
      // side is left guessing whether the other knows.
      const booking =
        input.scope === "this"
          ? await publicBookingService.findConfirmedBookingForHostEvent(
              userId,
              eventId,
            )
          : null;

      await deleteFromSync(
        userId,
        eventId,
        booking ? { ...input, invitation: "all" } : input,
      );

      if (input.scope === "this") {
        await publicBookingService.cancelReservationForHostDeletedEvent(
          eventId,
        );
      }

      if (booking) {
        const body: DeleteEventResponse = { notifiedGuest: booking.guestName };
        res.status(Status.OK).json(body);
        return;
      }
      res.status(Status.NO_CONTENT).send();
    } catch (e) {
      send(res, e);
    }
  };

  deleteAllByUser = async (req: SessionRequest, res: Response) => {
    try {
      const userToRemove = req.params["userId"] as string;
      const sessionUserId = req.session?.getUserId();
      // Defense in depth: even while verifyIsDev gates this route, never let
      // a session wipe another user's events.
      if (!sessionUserId || sessionUserId !== userToRemove) {
        throw eventMutationError(
          "INVALID_INPUT",
          "Cannot delete events for another user",
        );
      }
      const result = await eventService.deleteAllByUser(userToRemove);

      res.status(Status.OK).json(result);
    } catch (e) {
      send(res, e);
    }
  };
}

export default new EventController();
