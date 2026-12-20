import { faker } from "@faker-js/faker";
import {
  type CalendarId,
  type DateTime,
  type EventId,
  type TimeZone,
} from "@core/types/domain-primitives";
import {
  type CommandSubmitRequest,
  type SyncCommandInput,
} from "@core/types/sync/command.contracts";
import {
  commandSubmitOk,
  confirmedCommandSubmit,
  failedCommandSubmit,
} from "@backend/__tests__/helpers/command-submit-result";
import { BOOKING_CONFIRMATION_MAX_AGE_MS } from "@backend/booking/services/calendar-booking.port";
import { CalendarBookingService } from "@backend/booking/services/calendar-booking.service";
import calendarService from "@backend/calendar/services/calendar.service";
import { type SyncServiceClient } from "@backend/common/services/sync-service/sync-service.client";
import { EventMutationException } from "@backend/event/event.error";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

const userId = () => faker.database.mongodbObjectId();
const calendarId = () => faker.database.mongodbObjectId();

const submitRequestFrom = (submitCommand: {
  mock: { calls: unknown[][] };
}): CommandSubmitRequest => {
  const request = submitCommand.mock.calls[0]?.[1];
  if (!request) {
    throw new Error("Expected submitCommand to have been called");
  }
  return request as CommandSubmitRequest;
};

const createInputFrom = (
  request: CommandSubmitRequest,
): Extract<SyncCommandInput, { kind: "create" }> => {
  if (request.input.kind !== "create") {
    throw new Error("Expected create command input");
  }
  return request.input;
};

const busyResponse = {
  intervals: [],
  computedAt: "2026-09-01T12:00:00.000Z",
  connections: [],
  complete: true,
  issues: [],
  bookable: true,
};

const dummySubmit = () => mock(async () => confirmedCommandSubmit());

const serviceWithSubmit = (submitCommand: ReturnType<typeof mock>) =>
  new CalendarBookingService({
    queryBusyAvailability: mock(async () => ({
      ok: true as const,
      value: busyResponse,
    })),
    submitCommand,
  } as unknown as SyncServiceClient);

describe("CalendarBookingService", () => {
  beforeEach(() => {
    spyOn(calendarService, "getLocalCalendar").mockResolvedValue(null);
  });
  afterEach(() => {
    mock.restore();
  });

  it("covers Google reconcile lag so quiet calendars stay bookable", () => {
    const reconcileStaleAfterMs = 15 * 60_000;
    const reconcileSweepIntervalMs = 5 * 60_000;
    expect(BOOKING_CONFIRMATION_MAX_AGE_MS).toBeGreaterThanOrEqual(
      reconcileStaleAfterMs + reconcileSweepIntervalMs,
    );
  });

  it("queries busy availability with booking_confirmation purpose and reconcile-sized maxAge", async () => {
    const queryBusyAvailability = mock(async () => ({
      ok: true as const,
      value: busyResponse,
    }));
    const service = new CalendarBookingService({
      queryBusyAvailability,
      submitCommand: dummySubmit(),
    } as unknown as SyncServiceClient);

    const result = await service.getAvailability(userId(), {
      calendarIds: [calendarId() as CalendarId],
      start: "2026-09-01T12:00:00.000Z" as DateTime,
      end: "2026-09-02T12:00:00.000Z" as DateTime,
    });

    expect(result.bookable).toBe(true);
    expect(queryBusyAvailability).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        purpose: "booking_confirmation",
        maxAgeMs: BOOKING_CONFIRMATION_MAX_AGE_MS,
      }),
    );
  });

  it("allowlists the Compass-local calendar as unbacked busy", async () => {
    mock.restore();
    const localId = calendarId() as CalendarId;
    spyOn(calendarService, "getLocalCalendar").mockResolvedValue({
      _id: { toHexString: () => localId },
    } as never);
    const queryBusyAvailability = mock(async () => ({
      ok: true as const,
      value: busyResponse,
    }));
    const service = new CalendarBookingService({
      queryBusyAvailability,
      submitCommand: dummySubmit(),
    } as unknown as SyncServiceClient);

    await service.getAvailability(userId(), {
      calendarIds: [localId, calendarId() as CalendarId],
      start: "2026-09-01T12:00:00.000Z" as DateTime,
      end: "2026-09-02T12:00:00.000Z" as DateTime,
    });

    expect(queryBusyAvailability).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        unbackedCalendarIds: [localId],
      }),
    );
    expect(
      (queryBusyAvailability.mock.calls as unknown[][])[0]?.[1],
    ).not.toHaveProperty("excludeEventIds");
  });

  it("forwards excludeEventIds on the busy query when provided", async () => {
    const queryBusyAvailability = mock(async () => ({
      ok: true as const,
      value: busyResponse,
    }));
    const service = new CalendarBookingService({
      queryBusyAvailability,
      submitCommand: dummySubmit(),
    } as unknown as SyncServiceClient);
    const excluded = [faker.database.mongodbObjectId()] as EventId[];

    await service.getAvailability(userId(), {
      calendarIds: [calendarId() as CalendarId],
      start: "2026-09-01T12:00:00.000Z" as DateTime,
      end: "2026-09-02T12:00:00.000Z" as DateTime,
      excludeEventIds: excluded,
    });

    expect(queryBusyAvailability).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        excludeEventIds: excluded,
        purpose: "booking_confirmation",
      }),
    );
  });

  it("returns bookable false without throwing", async () => {
    const service = new CalendarBookingService({
      queryBusyAvailability: mock(async () => ({
        ok: true as const,
        value: { ...busyResponse, bookable: false },
      })),
      submitCommand: dummySubmit(),
    } as unknown as SyncServiceClient);

    const result = await service.getAvailability(userId(), {
      calendarIds: [calendarId() as CalendarId],
      start: "2026-09-01T12:00:00.000Z" as DateTime,
      end: "2026-09-02T12:00:00.000Z" as DateTime,
    });

    expect(result.bookable).toBe(false);
  });

  describe("when only stale calendars block booking", () => {
    const staleResponse = {
      ...busyResponse,
      complete: false,
      bookable: false,
      issues: [{ calendarId: calendarId(), reason: "stale" as const }],
      connections: [
        {
          connectionId: faker.database.mongodbObjectId(),
          state: "healthy" as const,
          lastSyncedAt: null,
          lastHealthyAt: null,
        },
      ],
    };
    const input = () => ({
      calendarIds: [calendarId() as CalendarId],
      start: "2026-09-01T12:00:00.000Z" as DateTime,
      end: "2026-09-02T12:00:00.000Z" as DateTime,
    });
    const instantRefresh = {
      waitMs: 3_000,
      pollMs: 1_000,
      sleep: async () => {},
    };

    it("asks Sync to pull now and returns the fresh answer", async () => {
      const responses = [staleResponse, staleResponse, busyResponse];
      const queryBusyAvailability = mock(async () => ({
        ok: true as const,
        value: responses.shift() ?? busyResponse,
      }));
      const refreshConnection = mock(async () => ({
        ok: true as const,
        value: {},
      }));
      const service = new CalendarBookingService(
        {
          queryBusyAvailability,
          refreshConnection,
          submitCommand: dummySubmit(),
        } as unknown as SyncServiceClient,
        instantRefresh,
      );

      const result = await service.getAvailability(userId(), input());

      expect(result.bookable).toBe(true);
      expect(refreshConnection).toHaveBeenCalledTimes(1);
      expect(queryBusyAvailability).toHaveBeenCalledTimes(3);
    });

    it("gives up after the wait and returns the stale answer", async () => {
      const queryBusyAvailability = mock(async () => ({
        ok: true as const,
        value: staleResponse,
      }));
      const service = new CalendarBookingService(
        {
          queryBusyAvailability,
          refreshConnection: mock(async () => {
            throw new Error("sync down");
          }),
          submitCommand: dummySubmit(),
        } as unknown as SyncServiceClient,
        instantRefresh,
      );

      const result = await service.getAvailability(userId(), input());

      expect(result.bookable).toBe(false);
      expect(queryBusyAvailability).toHaveBeenCalledTimes(4);
    });

    it("does not wait when a connection needs the host", async () => {
      const queryBusyAvailability = mock(async () => ({
        ok: true as const,
        value: {
          ...staleResponse,
          connections: [
            {
              ...staleResponse.connections[0],
              state: "actionRequired" as const,
            },
          ],
        },
      }));
      const refreshConnection = mock(async () => ({
        ok: true as const,
        value: {},
      }));
      const service = new CalendarBookingService(
        {
          queryBusyAvailability,
          refreshConnection,
          submitCommand: dummySubmit(),
        } as unknown as SyncServiceClient,
        instantRefresh,
      );

      const result = await service.getAvailability(userId(), input());

      expect(result.bookable).toBe(false);
      expect(refreshConnection).not.toHaveBeenCalled();
      expect(queryBusyAvailability).toHaveBeenCalledTimes(1);
    });
  });

  it("submits a booking create with conference and guest attendee", async () => {
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const service = serviceWithSubmit(submitCommand);

    const description =
      "Cancel: https://compasscalendar.com/cancel/x\n\nReschedule: https://compasscalendar.com/reschedule/x";

    await service.createBookingEvent(userId(), {
      calendarId: calendarId() as CalendarId,
      title: "Ada and Tyler",
      description,
      location: "12 Main St",
      start: "2026-09-01T15:00:00.000Z" as DateTime,
      end: "2026-09-01T15:30:00.000Z" as DateTime,
      timeZone: "America/Denver" as TimeZone,
      guest: { email: "ada@example.com", displayName: "Ada Lovelace" },
      createConference: true,
    });

    expect(submitCommand).toHaveBeenCalledTimes(1);
    const request = submitRequestFrom(submitCommand);
    const input = createInputFrom(request);
    expect(input.content.description).toBe(description);
    expect(input.content.location).toBe("12 Main St");
    expect(input).toMatchObject({
      kind: "create",
      invitation: "all",
      attendeesEdit: "replace",
      createConference: true,
      guestsCanInviteOthers: false,
    });
    expect(input.content.attendees).toEqual([
      {
        email: "ada@example.com",
        displayName: "Ada Lovelace",
        responseStatus: "needsAction",
      },
    ]);
    expect(input.content.conference).toBeNull();
  });

  it("omits createConference when the destination cannot mint a link", async () => {
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const service = serviceWithSubmit(submitCommand);

    await service.createBookingEvent(userId(), {
      calendarId: calendarId() as CalendarId,
      title: "Ada and Tyler",
      description: "Zoom: https://example.com/meet",
      start: "2026-09-01T15:00:00.000Z" as DateTime,
      end: "2026-09-01T15:30:00.000Z" as DateTime,
      timeZone: "America/Denver" as TimeZone,
      guest: { email: "ada@example.com", displayName: "Ada Lovelace" },
      createConference: false,
    });

    expect(submitCommand).toHaveBeenCalledTimes(1);
    const request = submitRequestFrom(submitCommand);
    const input = createInputFrom(request);
    expect(input.createConference).toBe(false);
    expect(input.content.conference).toBeNull();
  });

  it("rejects empty guest email before submit", async () => {
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const service = serviceWithSubmit(submitCommand);

    await expect(
      service.createBookingEvent(userId(), {
        calendarId: calendarId() as CalendarId,
        title: "Ada and Tyler",
        description: "",
        start: "2026-09-01T15:00:00.000Z" as DateTime,
        end: "2026-09-01T15:30:00.000Z" as DateTime,
        timeZone: "America/Denver" as TimeZone,
        guest: { email: "   ", displayName: null },
        createConference: true,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(submitCommand).not.toHaveBeenCalled();
  });

  it("submits a booking update with the new title", async () => {
    const eventId = faker.database.mongodbObjectId() as EventId;
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const service = serviceWithSubmit(submitCommand);

    await service.updateBookingEvent(userId(), {
      eventId: eventId as EventId,
      title: "Grace and Tyler",
      description: "bring tea",
      start: "2026-09-01T15:00:00.000Z" as DateTime,
      end: "2026-09-01T15:30:00.000Z" as DateTime,
      timeZone: "America/Denver" as TimeZone,
      guest: { email: "ada@example.com", displayName: "Grace Hopper" },
      expectedVersion: "etag-1",
      operationId: "op-1",
    });

    expect(submitCommand).toHaveBeenCalledTimes(1);
    const request = submitRequestFrom(submitCommand);
    expect(request).toMatchObject({
      eventId,
      expectedVersion: "etag-1",
      input: {
        kind: "update",
        invitation: "all",
        attendeesEdit: "preserve",
        scope: "all",
        recurrenceId: null,
        content: {
          title: "Grace and Tyler",
          description: "bring tea",
          location: null,
        },
        schedule: {
          kind: "timed",
          start: "2026-09-01T15:00:00.000Z" as DateTime,
          end: "2026-09-01T15:30:00.000Z" as DateTime,
          timeZone: "America/Denver" as TimeZone,
        },
      },
    });
    expect(request.idempotencyKey as string).toBe(`update:${eventId}:op-1`);
    expect(request.input).not.toHaveProperty("createConference");
    if (request.input.kind === "update") {
      expect(request.input.content?.attendees).toEqual([]);
      expect(request.input.content?.conference).toBeNull();
    } else {
      throw new Error("Expected update command input");
    }
  });

  it("submits a content-only booking update without a schedule", async () => {
    const eventId = faker.database.mongodbObjectId() as EventId;
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const service = serviceWithSubmit(submitCommand);

    await service.updateBookingEvent(userId(), {
      eventId: eventId as EventId,
      title: "Grace and Tyler",
      description: "bring tea",
      timeZone: "America/Denver" as TimeZone,
      guest: { email: "ada@example.com", displayName: "Grace Hopper" },
      operationId: "op-notes",
    });

    const request = submitRequestFrom(submitCommand);
    expect(request.expectedVersion).toBeNull();
    expect(request.input).toMatchObject({
      kind: "update",
      content: { title: "Grace and Tyler", description: "bring tea" },
    });
    expect(request.input).not.toHaveProperty("schedule");
    expect(request.idempotencyKey as string).toBe(`update:${eventId}:op-notes`);
  });

  it("submits a schedule-only booking update without content", async () => {
    const eventId = faker.database.mongodbObjectId() as EventId;
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const service = serviceWithSubmit(submitCommand);

    await service.updateBookingEvent(userId(), {
      eventId: eventId as EventId,
      start: "2026-09-01T16:00:00.000Z" as DateTime,
      end: "2026-09-01T16:30:00.000Z" as DateTime,
      timeZone: "America/Denver" as TimeZone,
      guest: { email: "ada@example.com", displayName: "Ada Lovelace" },
      operationId: "op-slot",
    });

    const request = submitRequestFrom(submitCommand);
    expect(request.input).toMatchObject({
      kind: "update",
      schedule: {
        kind: "timed",
        start: "2026-09-01T16:00:00.000Z",
        end: "2026-09-01T16:30:00.000Z",
      },
    });
    expect(request.input).not.toHaveProperty("content");
    expect(request.idempotencyKey as string).toBe(`update:${eventId}:op-slot`);
  });

  it("keys retries by operation identity, not by content", async () => {
    const eventId = faker.database.mongodbObjectId() as EventId;
    const first = mock(async () => confirmedCommandSubmit());
    const second = mock(async () => confirmedCommandSubmit());
    const payload = {
      eventId: eventId as EventId,
      title: "Ada and Tyler",
      description: "notes",
      start: "2026-09-01T15:00:00.000Z" as DateTime,
      end: "2026-09-01T15:30:00.000Z" as DateTime,
      timeZone: "America/Denver" as TimeZone,
      guest: { email: "ada@example.com", displayName: "Ada Lovelace" },
    };

    await serviceWithSubmit(first).updateBookingEvent(userId(), {
      ...payload,
      operationId: "op-a",
    });
    await serviceWithSubmit(second).updateBookingEvent(userId(), {
      ...payload,
      start: "2026-09-01T16:00:00.000Z" as DateTime,
      end: "2026-09-01T16:30:00.000Z" as DateTime,
      timeZone: "Europe/London" as TimeZone,
      operationId: "op-a",
    });
    expect(submitRequestFrom(first).idempotencyKey as string).toBe(
      `update:${eventId}:op-a`,
    );
    expect(submitRequestFrom(second).idempotencyKey as string).toBe(
      `update:${eventId}:op-a`,
    );
  });

  it("gives a later matching edit a new operation identity", async () => {
    const eventId = faker.database.mongodbObjectId() as EventId;
    const first = mock(async () => confirmedCommandSubmit());
    const second = mock(async () => confirmedCommandSubmit());
    const payload = {
      eventId: eventId as EventId,
      title: "Ada and Tyler",
      description: "notes",
      timeZone: "America/Denver" as TimeZone,
      guest: { email: "ada@example.com", displayName: "Ada Lovelace" },
    };

    await serviceWithSubmit(first).updateBookingEvent(userId(), {
      ...payload,
      operationId: "op-1",
    });
    await serviceWithSubmit(second).updateBookingEvent(userId(), {
      ...payload,
      operationId: "op-2",
    });
    expect(submitRequestFrom(first).idempotencyKey as string).toBe(
      `update:${eventId}:op-1`,
    );
    expect(submitRequestFrom(second).idempotencyKey as string).toBe(
      `update:${eventId}:op-2`,
    );
  });

  it("submits delete with invitation all", async () => {
    const eventId = faker.database.mongodbObjectId() as EventId;
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const service = serviceWithSubmit(submitCommand);

    await service.deleteBookingEvent(userId(), { eventId: eventId as EventId });

    expect(submitCommand).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        eventId,
        input: {
          kind: "delete",
          invitation: "all",
          scope: "all",
          recurrenceId: null,
        },
      }),
    );
  });

  const bookingCreateInput = () => ({
    calendarId: calendarId() as CalendarId,
    title: "Ada and Tyler",
    description: "",
    start: "2026-09-01T15:00:00.000Z" as DateTime,
    end: "2026-09-01T15:30:00.000Z" as DateTime,
    timeZone: "America/Denver" as TimeZone,
    guest: {
      email: "ada@example.com",
      displayName: "Ada Lovelace" as string | null,
    },
    createConference: true,
  });

  const bookingUpdateInput = (eventId: EventId) => ({
    eventId,
    title: "Grace and Tyler",
    description: "bring tea",
    start: "2026-09-01T15:00:00.000Z" as DateTime,
    end: "2026-09-01T15:30:00.000Z" as DateTime,
    timeZone: "America/Denver" as TimeZone,
    guest: {
      email: "ada@example.com",
      displayName: "Grace Hopper" as string | null,
    },
    operationId: faker.database.mongodbObjectId(),
  });

  it("rejects failed, cancelled, and nonterminal outcomes on create, update, and delete", async () => {
    const outcomes = [
      failedCommandSubmit("permanentProviderError"),
      commandSubmitOk({ state: "cancelled" }),
      commandSubmitOk({ state: "pending" }),
      commandSubmitOk({ state: "applying" }),
      commandSubmitOk({ state: "reconciling" }),
    ];

    for (const outcome of outcomes) {
      const createSubmit = mock(async () => outcome);
      await expect(
        serviceWithSubmit(createSubmit).createBookingEvent(
          userId(),
          bookingCreateInput(),
        ),
      ).rejects.toBeInstanceOf(EventMutationException);
      expect(createSubmit).toHaveBeenCalledTimes(1);

      const eventId = faker.database.mongodbObjectId() as EventId;
      const updateSubmit = mock(async () => outcome);
      await expect(
        serviceWithSubmit(updateSubmit).updateBookingEvent(
          userId(),
          bookingUpdateInput(eventId),
        ),
      ).rejects.toBeInstanceOf(EventMutationException);

      const deleteSubmit = mock(async () => outcome);
      await expect(
        serviceWithSubmit(deleteSubmit).deleteBookingEvent(userId(), {
          eventId,
        }),
      ).rejects.toBeInstanceOf(EventMutationException);
    }
  });

  it("returns a minted event id only after a confirmed create", async () => {
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const eventId = await serviceWithSubmit(submitCommand).createBookingEvent(
      userId(),
      bookingCreateInput(),
    );
    expect(eventId).toMatch(/^[a-f0-9]{24}$/);
    expect(submitCommand).toHaveBeenCalledTimes(1);
  });

  it("reuses a caller-supplied event id on create submit", async () => {
    const submitCommand = mock(async () => confirmedCommandSubmit());
    const eventId = faker.database.mongodbObjectId() as EventId;
    const returned = await serviceWithSubmit(submitCommand).createBookingEvent(
      userId(),
      { ...bookingCreateInput(), eventId },
    );
    expect(returned).toBe(eventId);
    const request = submitRequestFrom(submitCommand);
    expect(request.eventId).toBe(eventId);
    expect(request.idempotencyKey.startsWith(`create:${eventId}`)).toBe(true);
  });
});
