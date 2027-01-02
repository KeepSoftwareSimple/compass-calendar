import { type Response } from "express";
import { ObjectId } from "mongodb";
import type Stripe from "stripe";
import { type SessionRequest } from "supertokens-node/framework/express";
import { BaseError } from "@core/errors/errors.base";
import { Status } from "@core/errors/status.codes";
import { AdminPutBookingPageInputSchema } from "@core/types/booking.contracts";
import {
  type CalendarId,
  type DateTime,
  type TimeZone,
} from "@core/types/domain-primitives";
import {
  type CommandSubmitRequest,
  type SyncCommandInput,
} from "@core/types/sync/command.contracts";
import { BaseDriver } from "@backend/__tests__/drivers/base.driver";
import { UserDriver } from "@backend/__tests__/drivers/user.driver";
import {
  commandSubmitOk,
  confirmedCommandSubmit,
} from "@backend/__tests__/helpers/command-submit-result";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { mockEnv } from "@backend/__tests__/helpers/mock.setup";
import * as billingGuard from "@backend/billing/billing.guard";
import {
  generateCancelToken,
  hashCancelToken,
} from "@backend/booking/booking-cancel-token";
import { ensureBookingIndexes } from "@backend/booking/booking-indexes";
import { bookingOperationRepository } from "@backend/booking/booking-operation.repository";
import { bookingPageRepository } from "@backend/booking/booking-page.repository";
import { bookingReservationRepository } from "@backend/booking/booking-reservation.repository";
import {
  bookingOwnerEmailHash,
  bookingSlugRetiredUntil,
} from "@backend/booking/booking-slug-retirement";
import bookingPageService from "@backend/booking/services/booking-page.service";
import { type CalendarBookingPort } from "@backend/booking/services/calendar-booking.port";
import { CalendarBookingService } from "@backend/booking/services/calendar-booking.service";
import * as meetPaymentConfig from "@backend/booking/services/meet-payment.config";
import { MEET_PAYMENT_KIND } from "@backend/booking/services/meet-payment.stripe";
import {
  beginMeetHostOnboarding,
  meetHostPaymentsStatus,
} from "@backend/booking/services/meet-payment-host.service";
import { applyMeetConnectEvent } from "@backend/booking/services/meet-payment-settlement.service";
import {
  getMeetPaymentTrialStatus,
  startMeetPaymentTrial,
} from "@backend/booking/services/meet-payment-trial.service";
import {
  PublicBookingService,
  publicBookingCompensationLog,
  publicBookingSlotsLog,
} from "@backend/booking/services/public-booking.service";
import calendarService from "@backend/calendar/services/calendar.service";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { type SyncServiceClient } from "@backend/common/services/sync-service/sync-service.client";
import * as syncServiceFactory from "@backend/common/services/sync-service/sync-service.factory";
import eventController from "@backend/event/controllers/event.controller";
import { eventMutationError } from "@backend/event/event.error";
import userService from "@backend/user/services/user.service";
import { zoomService } from "@backend/zoom/zoom.service";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from "bun:test";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const utcDatePlusDays = (isoDate: string, days: number): string => {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + days))
    .toISOString()
    .slice(0, 10);
};

/**
 * The Monday after the frozen clock (2026-09-07, see beforeAll), inside the
 * fixture's 60 day horizon. Pinned on purpose: a "next Monday" computed from
 * the real clock drifted past that horizon on 2026-11-02 and every slot
 * disappeared, failing 62 tests for every PR in the merge queue.
 */
const BOOKING_MONDAY = "2026-09-14";
const BOOKING_TUESDAY = utcDatePlusDays(BOOKING_MONDAY, 1);

const guestReadToken = (cancelUrl: string): string => {
  const token = new URL(cancelUrl).searchParams.get("token");
  if (!token) {
    throw new Error("expected guest read token on cancel URL");
  }
  return token;
};

const calendarId = () => new ObjectId().toString();

const writableCalendar = (id = calendarId()) => ({
  id,
  tenantId: new ObjectId().toString(),
  principalId: new ObjectId().toString(),
  connectionId: new ObjectId().toString(),
  providerCalendarId: "primary",
  displayName: "Work",
  color: "#9fe1e7",
  active: true,
  primary: true,
  accessRole: "owner" as const,
  capabilities: {
    canReadEvents: true,
    canWriteEvents: true,
    canReadBusy: true,
    canInviteAttendees: true,
  },
  createsGoogleMeet: true,
  createdAt: "2026-07-01T00:00:00.000Z",
  updatedAt: "2026-07-20T12:00:00.000Z",
});

const healthyConnection = () => ({
  id: new ObjectId().toString(),
  tenantId: new ObjectId().toString(),
  principalId: new ObjectId().toString(),
  provider: "google" as const,
  account: {
    providerAccountId: "112233445566778899000",
    email: "user@gmail.com",
    displayName: "Test User",
  },
  capabilities: ["readEvents", "writeEvents"] as const,
  state: "healthy" as const,
  stateReason: null,
  lastSyncedAt: "2026-07-20T12:00:00.000Z",
  lastHealthyAt: "2026-07-20T12:00:00.000Z",
  createdAt: "2026-07-01T00:00:00.000Z",
  updatedAt: "2026-07-20T12:00:00.000Z",
});

const appleConnection = () => ({
  ...healthyConnection(),
  provider: "apple" as const,
  account: {
    providerAccountId: "apple-principal",
    email: "host@icloud.com",
    displayName: "Apple Host",
  },
});

type TestSyncConnection =
  | ReturnType<typeof healthyConnection>
  | ReturnType<typeof appleConnection>
  | ReturnType<typeof microsoftConnection>;

const submitRequestFrom = (submitCommand: {
  mock: { calls: unknown[][] };
}): CommandSubmitRequest => {
  const request = submitCommand.mock.calls[0]?.[1];
  if (!request) {
    throw new Error("Expected submitCommand to have been called");
  }
  return request as CommandSubmitRequest;
};

const createInputFrom = (submitCommand: {
  mock: { calls: unknown[][] };
}): Extract<SyncCommandInput, { kind: "create" }> => {
  const request = submitRequestFrom(submitCommand);
  if (request.input.kind !== "create") {
    throw new Error("Expected a create command submit");
  }
  return request.input;
};

const microsoftConnection = (withTeams = true) => ({
  ...healthyConnection(),
  provider: "microsoft" as const,
  account: {
    providerAccountId: "microsoft-principal",
    email: "host@outlook.com",
    displayName: "Microsoft Host",
  },
  capabilities: withTeams
    ? (["readEvents", "writeEvents", "createTeamsMeeting"] as const)
    : (["readEvents", "writeEvents"] as const),
});

const samplePutInput = (overrides: Record<string, unknown> = {}) => {
  const destination = calendarId();
  return AdminPutBookingPageInputSchema.parse({
    enabled: true,
    durationMinutes: 30,
    destinationCalendarId: destination,
    blockingCalendarIds: [destination],
    timeZone: "UTC",
    weeklyAvailability: [{ weekday: 1, start: "09:00", end: "17:00" }],
    minNoticeHours: 0,
    maxHorizonDays: 60,
    ...overrides,
  });
};

const createNamedUser = async (name: string) => {
  const created = await userService.createUser(
    UserDriver.generateGoogleUser({ name }),
  );
  return new ObjectId(created.userId);
};

const busyResponse = (bookable = true) => ({
  intervals: [],
  computedAt: `${BOOKING_MONDAY}T12:00:00.000Z`,
  connections: [],
  complete: true,
  issues: [],
  bookable,
});

describe("PublicBookingService", () => {
  let syncSpies: Array<{ mockRestore: () => void }> = [];
  let createBookingEvent: ReturnType<typeof mock>;
  let deleteBookingEvent: ReturnType<typeof mock>;
  let updateBookingEvent: ReturnType<typeof mock>;
  let getAvailability: ReturnType<typeof mock>;
  let service: PublicBookingService;
  let calendarBookingPort: CalendarBookingPort;

  beforeAll(async () => {
    await setupTestDb(import.meta.url);
    await ensureBookingIndexes();
    // Every slot below is pinned to BOOKING_MONDAY, inside the fixture's
    // weekday-1 09:00-17:00 window. assertSlotAvailable rejects a slot that
    // starts before now + minNoticeHours and after now + maxHorizonDays, so
    // "now" is frozen to the Monday before it. Set after the Mongo
    // connection is established so the driver's own timeouts are measured
    // against the real clock.
    setSystemTime(new Date("2026-09-07T08:00:00.000Z"));
  });

  beforeEach(async () => {
    await cleanupCollections();
    syncSpies.forEach((spy) => spy.mockRestore());
    syncSpies = [];

    createBookingEvent = mock(
      async (_userId: string, input: { eventId?: string }) =>
        input.eventId ?? new ObjectId().toString(),
    );
    deleteBookingEvent = mock(async () => undefined);
    updateBookingEvent = mock(async () => undefined);
    getAvailability = mock(async () => busyResponse(true));

    const port: CalendarBookingPort = {
      getAvailability,
      createBookingEvent,
      updateBookingEvent,
      deleteBookingEvent,
    };
    calendarBookingPort = port;
    service = new PublicBookingService(port);
  });

  afterAll(async () => {
    setSystemTime();
    await cleanupTestDb();
  });

  const mockSyncCatalog = (
    calendars: ReturnType<typeof writableCalendar>[],
    connections: ReadonlyArray<{ id: string; state: string }>,
  ) => {
    syncSpies.forEach((spy) => spy.mockRestore());
    syncSpies = [];
    syncSpies.push(
      spyOn(syncServiceFactory, "getSyncServiceClient").mockReturnValue({
        listConnections: mock(() =>
          Promise.resolve({
            ok: true as const,
            value: { connections },
          }),
        ),
        listCalendars: mock(() =>
          Promise.resolve({
            ok: true as const,
            value: { calendars },
          }),
        ),
        listFullEvents: mock(() =>
          Promise.resolve({
            ok: true as const,
            value: { instances: [], nextCursor: null },
          }),
        ),
      } as never),
    );
  };

  const mockHealthySync = (
    calendars: ReturnType<typeof writableCalendar>[],
    connection: TestSyncConnection = healthyConnection(),
  ) => {
    const wired = calendars.map((calendar) => ({
      ...calendar,
      connectionId: connection.id,
    }));
    mockSyncCatalog(wired, [connection]);
    return { connection, calendars: wired };
  };

  const enableBookingPage = async (
    slugName = "Host User",
    overrides: Record<string, unknown> = {},
    useRealBilling = false,
  ) => {
    const userId = await createNamedUser(slugName);
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    if (useRealBilling) {
      spyOn(billingGuard, "assertBillingAllowsWrites").mockRestore();
    } else {
      spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
        undefined,
      );
    }
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
        ...overrides,
      }),
    );
    const slug = "slug" in page ? page.slug : "";
    const pageId = "id" in page ? new ObjectId(page.id) : new ObjectId();
    return { userId, slug, calendarId: calendar.id, pageId };
  };

  const seedConfirmedReservation = async (
    pageId: ObjectId,
    slotStart: string,
    slotEnd: string,
  ) =>
    bookingReservationRepository.insert({
      _id: new ObjectId(),
      pageId,
      slotStart: new Date(slotStart),
      slotEnd: new Date(slotEnd),
      guestName: "Rival Guest",
      guestEmail: "rival@example.com",
      notes: null,
      guestTimeZone: "UTC" as TimeZone,
      status: "confirmed",
      calendarEventId: "rival-evt",
      cancelTokenHash: "b".repeat(64),
    });

  it("returns 404-equivalent for disabled slug via PAGE_NOT_FOUND", async () => {
    const userId = await createNamedUser("Disabled Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        enabled: false,
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    expect("slug" in page).toBe(false);

    await expect(service.getPublicPage("missingpage")).rejects.toMatchObject({
      bookingCode: "PAGE_NOT_FOUND",
    });
  });

  describe("a deleted host's address", () => {
    const createHost = async (name: string, email: string) => {
      const created = await userService.createUser(
        UserDriver.generateGoogleUser({ name, email }),
      );
      return new ObjectId(created.userId);
    };

    const publishPage = async (userId: ObjectId, slug: string) => {
      const calendar = writableCalendar();
      mockHealthySync([calendar]);
      return bookingPageService.putAdminPage(
        userId,
        samplePutInput({
          slug,
          destinationCalendarId: calendar.id,
          blockingCalendarIds: [calendar.id],
        }),
      );
    };

    const deleteHost = async (userId: ObjectId, email: string) => {
      await bookingPageRepository.retireForDeletedUser(
        userId,
        bookingOwnerEmailHash({
          email,
          google: { googleId: "g" } as never,
        }),
        bookingSlugRetiredUntil(new Date()),
      );
      await mongoService.user.deleteOne({ _id: userId });
    };

    beforeEach(() => {
      spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
        undefined,
      );
    });

    it("answers not found, not a conflict, when the account is gone", async () => {
      const userId = await createHost("Gone Host", "gone@example.com");
      await publishPage(userId, "gone-host");
      await mongoService.user.deleteOne({ _id: userId });

      await expect(service.getPublicPage("gone-host")).rejects.toMatchObject({
        bookingCode: "PAGE_NOT_FOUND",
      });
    });

    it("stops resolving and holds the address from other people", async () => {
      const userId = await createHost("Held Host", "held@example.com");
      await publishPage(userId, "held-host");
      await deleteHost(userId, "held@example.com");

      await expect(service.getPublicPage("held-host")).rejects.toMatchObject({
        bookingCode: "PAGE_NOT_FOUND",
      });
      const stranger = await createHost("Stranger", "stranger@example.com");
      await expect(publishPage(stranger, "held-host")).rejects.toMatchObject({
        bookingCode: "SLUG_TAKEN",
      });
      expect(await bookingPageRepository.listTakenSlugs()).toContain(
        "held-host",
      );
    });

    it("lets the same person claim it back during the hold", async () => {
      const userId = await createHost("Returning Host", "back@example.com");
      await publishPage(userId, "returning-host");
      await deleteHost(userId, "back@example.com");

      const returning = await createHost("Returning Host", "Back@Example.com");
      const page = await publishPage(returning, "returning-host");

      expect("slug" in page && page.slug).toBe("returning-host");
      expect(await service.getPublicPage("returning-host")).toEqual(
        expect.objectContaining({ hostDisplayName: "Returning Host" }),
      );
    });

    it("frees the address for anyone once the hold ends", async () => {
      const userId = await createHost("Expired Host", "expired@example.com");
      await publishPage(userId, "expired-host");
      await deleteHost(userId, "expired@example.com");
      await mongoService.bookingPage.updateOne(
        { userId },
        { $set: { retiredUntil: new Date(Date.now() - 1000) } },
      );

      const next = await createHost("Next Host", "next@example.com");
      const page = await publishPage(next, "expired-host");

      expect("slug" in page && page.slug).toBe("expired-host");
    });
  });

  it("keeps the old slug working after a rename", async () => {
    const userId = await createNamedUser("Rename Public Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const input = samplePutInput({
      destinationCalendarId: calendar.id,
      blockingCalendarIds: [calendar.id],
    });
    const page = await bookingPageService.putAdminPage(userId, input);
    const oldSlug = "slug" in page ? page.slug : "";
    expect(oldSlug).toBe("renamepublichost");

    const renamed = await bookingPageService.putAdminPage(userId, {
      ...input,
      slug: "new-public-slug",
    });
    expect("slug" in renamed && renamed.slug).toBe("new-public-slug");

    // The old address keeps resolving to the same page after a rename.
    expect(await service.getPublicPage(oldSlug)).toEqual(
      expect.objectContaining({ hostDisplayName: "Rename Public Host" }),
    );

    const publicPage = await service.getPublicPage("new-public-slug");
    expect(publicPage).toEqual(
      expect.objectContaining({
        hostDisplayName: "Rename Public Host",
        enabled: true,
      }),
    );
  });

  it("finds the booking behind a host's event, only for that host", async () => {
    const { userId, pageId } = await enableBookingPage();
    await seedConfirmedReservation(
      pageId,
      `${BOOKING_MONDAY}T10:00:00.000Z`,
      `${BOOKING_MONDAY}T10:30:00.000Z`,
    );

    const found = await service.findConfirmedBookingForHostEvent(
      userId.toHexString(),
      "rival-evt",
    );
    expect(found?.guestName).toBe("Rival Guest");
    expect(
      await service.findConfirmedBookingForHostEvent(
        new ObjectId().toHexString(),
        "rival-evt",
      ),
    ).toBeNull();
    expect(
      await service.findConfirmedBookingForHostEvent(
        userId.toHexString(),
        "other-evt",
      ),
    ).toBeNull();
  });

  it("confirms a reservation and calls createBookingEvent once", async () => {
    const { slug } = await enableBookingPage();
    const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z`;

    const response = await service.createReservation(slug, {
      slotStart,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(createBookingEvent).toHaveBeenCalledTimes(1);
    expect(
      (createBookingEvent.mock.calls as unknown[][])[0]?.[1],
    ).toMatchObject({
      guest: { email: "ada@example.com", displayName: "Ada Lovelace" },
    });
    expect(response.reservationId).toBeTruthy();
    expect(response.cancelUrl).toContain("token=");
    expect(response.rescheduleUrl).toContain("token=");
    expect(response.cancelUrl).toContain("/meet/cancel/");
    expect(response.rescheduleUrl).toContain("/meet/reschedule/");
  });

  it("does not send a priced meeting to the calendar through the ordinary booking endpoint", async () => {
    const { slug } = await enableBookingPage();
    const page = await bookingPageRepository.findBySlug(slug);
    if (!page) throw new Error("Expected a page fixture");
    const { _id, userId, createdAt, updatedAt, ...fields } = page;
    await bookingPageRepository.upsertByUserId(userId, {
      ...fields,
      meetingTypes: [
        {
          id: "default",
          label: "Paid consultation",
          durationMinutes: 30,
          paymentPrice: { amountMinor: 5000, currency: "usd" },
        },
      ],
    });
    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "PAYMENT_REQUIRED" });
    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it.each([
    "success",
    "trial expires after checkout",
    "unpaid cancellation",
    "unpaid expiration",
    "missing webhook while paused",
    "unavailable",
    "time off added",
  ] as const)(
    "settles a paid checkout after %s without double-booking",
    async (scenario) => {
      const account = "acct_CompassFixture";
      const trialJourney = scenario === "trial expires after checkout";
      using _billing = mockEnv(
        trialJourney
          ? {
              BILLING_ENFORCEMENT: true,
              BILLING_BYPASS_EMAILS: [],
              STRIPE_SECRET_KEY: "rk_test_fixture",
              STRIPE_WEBHOOK_SECRET: "whsec_fixture",
              STRIPE_PRICE_ID: "price_fixture",
              STRIPE_PUBLISHABLE_KEY: "pk_test_fixture",
            }
          : {},
      );
      const price = { amountMinor: 5000, currency: "usd" } as const;
      const config = CONFIG.MEET_STRIPE_PAYMENT_CONFIGURATION;
      const emailProvider = CONFIG.EMAIL_PROVIDER;
      const hostEmailEnabled = CONFIG.BOOKING_HOST_EMAIL_ENABLED;
      let attemptId = "";
      let phase: "open" | "expired" | "complete" = "open";
      const stripeSession = () =>
        ({
          object: "checkout.session",
          id: "cs_test_CompassFixture",
          url: "https://checkout.stripe.com/fixture",
          mode: "payment",
          status: phase,
          payment_status: phase === "complete" ? "paid" : "unpaid",
          payment_intent: phase === "complete" ? "pi_CompassFixture" : null,
          client_reference_id: attemptId,
          metadata: { kind: MEET_PAYMENT_KIND },
          amount_total: price.amountMinor,
          currency: price.currency,
          livemode: false,
        }) as Stripe.Checkout.Session;
      const refund = mock(async () => ({
        id: "re_CompassFixture",
        status: "succeeded",
      }));
      let hostReady = !trialJourney;
      const createHostAccount = mock(async () => ({ id: account }));
      const createHostOnboardingLink = mock(async () => ({
        url: "https://connect.stripe.com/fixture",
      }));
      const gateway = spyOn(
        meetPaymentConfig,
        "meetStripeGateway",
      ).mockReturnValue({
        hostCanCharge: async () => hostReady,
        createHostAccount,
        createHostOnboardingLink,
        createCheckout: async (
          _account: string,
          input: { attemptId: string },
        ) => {
          attemptId = input.attemptId;
          return stripeSession();
        },
        retrieveCheckout: async () => stripeSession(),
        expireCheckout: async () => {
          phase = "expired";
          return stripeSession();
        },
        refundUnfulfilledBooking: refund,
      } as unknown as NonNullable<
        ReturnType<typeof meetPaymentConfig.meetStripeGateway>
      >);
      const enabled = spyOn(
        meetPaymentConfig,
        "acceptsNewMeetCheckouts",
      ).mockReturnValue(true);
      CONFIG.MEET_STRIPE_PAYMENT_CONFIGURATION = "pmc_CompassFixture";
      CONFIG.EMAIL_PROVIDER = "log";
      CONFIG.BOOKING_HOST_EMAIL_ENABLED = true;
      try {
        // For the trial journey, publish as a verified free host with the
        // actual billing guard instead of the usual mock Pro access.
        const { slug, userId, calendarId } = await enableBookingPage(
          "Paid Meet Fixture",
          {},
          trialJourney,
        );
        const page = await bookingPageRepository.findBySlug(slug);
        if (!page) throw new Error("Expected a page fixture");
        const { _id, userId: _userId, createdAt, updatedAt, ...fields } = page;
        const meetingTypes = [
          {
            id: "default",
            label: "Paid consultation",
            durationMinutes: 30,
            paymentPrice: price,
            questions: [
              {
                id: "company",
                label: "Company",
                kind: "short" as const,
                required: true,
              },
            ],
          },
          { id: "free-type", label: "Free intro", durationMinutes: 15 },
        ];
        if (trialJourney) {
          // Stripe and the provider are external seams, but no direct writes
          // seed trial access, merchant association or priced settings.
          const settings = samplePutInput({
            destinationCalendarId: calendarId,
            blockingCalendarIds: [calendarId],
            meetingTypes,
          });
          await expect(
            bookingPageService.putAdminPage(userId, settings),
          ).rejects.toMatchObject({ bookingCode: "BILLING_REQUIRED" });
          expect(await getMeetPaymentTrialStatus(userId)).toEqual({
            state: "available",
          });
          expect(await meetHostPaymentsStatus(userId)).toBe("not_connected");
          await expect(startMeetPaymentTrial(userId)).rejects.toMatchObject({
            bookingCode: "PAYMENT_UNAVAILABLE",
          });
          await beginMeetHostOnboarding(userId);
          await beginMeetHostOnboarding(userId);
          expect(createHostAccount).toHaveBeenCalledTimes(1);
          const returnUrl = new URL("/meetings", CONFIG.FRONTEND_URL).href;
          expect(createHostOnboardingLink).toHaveBeenCalledTimes(2);
          expect(createHostOnboardingLink).toHaveBeenCalledWith(account, {
            refresh: returnUrl,
            return: returnUrl,
          });
          expect(await meetHostPaymentsStatus(userId)).toBe("setup_required");
          await expect(startMeetPaymentTrial(userId)).rejects.toMatchObject({
            bookingCode: "PAYMENT_UNAVAILABLE",
          });
          hostReady = true;
          expect(await meetHostPaymentsStatus(userId)).toBe("ready");
          const activated = await startMeetPaymentTrial(userId);
          expect(activated.state).toBe("active");
          expect(await startMeetPaymentTrial(userId)).toEqual(activated);
          await expect(
            bookingPageService.putAdminPage(userId, settings),
          ).resolves.toMatchObject({ slug, meetingTypes });
          expect((await service.getPublicPage(slug)).meetingTypes).toEqual(
            meetingTypes,
          );
          expect(
            (await mongoService.user.findOne({ _id: userId }))?.billing,
          ).toBeUndefined();
          const range = {
            start: `${BOOKING_MONDAY}T00:00:00.000Z`,
            end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
            timeZone: "UTC",
          };
          expect(
            (await service.getPublicPage(slug)).paidBookingsPaused,
          ).toBeUndefined();
          await expect(
            service.getSlots(slug, { ...range, meetingTypeId: "default" }),
          ).resolves.toMatchObject({ bookable: true });
        } else {
          await bookingPageRepository.upsertByUserId(userId, {
            ...fields,
            stripeMerchantId: account,
            meetingTypes,
          });
        }
        const token = generateCancelToken();
        const paidInput = {
          slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
          guestName: "Ada Lovelace",
          guestEmail: "ada@example.com",
          guestTimeZone: "UTC",
          durationMinutes: 30,
          meetingTypeId: "default",
          token,
          expectedPrice: price,
        };
        await expect(
          service.beginPaidCheckout(slug, paidInput),
        ).rejects.toMatchObject({
          bookingCode: "INVALID_INPUT",
        });
        expect(
          await bookingOperationRepository.findByPaymentTokenHash(
            hashCancelToken(token),
          ),
        ).toBeNull();
        expect(attemptId).toBe("");
        const answers = [
          { questionId: "company", value: "Analytical Engines" },
        ];
        await service.beginPaidCheckout(slug, { ...paidInput, answers });
        const hold = await bookingOperationRepository.findByPaymentTokenHash(
          hashCancelToken(token),
        );
        if (!hold) throw new Error("Expected a persisted payment hold");
        const expectedAnswers = [
          { question: "Company", answer: "Analytical Engines" },
        ];
        expect(hold.answers).toEqual(expectedAnswers);
        const reservation = () =>
          bookingReservationRepository.findById(hold.reservationId);
        const emailRows = () =>
          mongoService.emailSend
            .find({ reservationId: hold.reservationId })
            .toArray();
        const makePaymentPollDue = () =>
          mongoService.bookingOperation.updateOne(
            { _id: hold._id },
            { $set: { nextAttemptAt: new Date() } },
          );
        await service.recoverDueOperations();
        expect(await reservation()).toBeNull();
        expect(createBookingEvent).not.toHaveBeenCalled();
        expect(await emailRows()).toHaveLength(0);

        // A stale guest screen must not book an overlapping free meeting
        // after another guest has entered a paid Checkout.
        await expect(
          service.createReservation(slug, {
            slotStart: `${BOOKING_MONDAY}T10:15:00.000Z`,
            guestName: "Grace Hopper",
            guestEmail: "grace@example.com",
            guestTimeZone: "UTC",
            durationMinutes: 15,
            meetingTypeId: "free-type",
          }),
        ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
        expect(createBookingEvent).not.toHaveBeenCalled();

        if (scenario === "unpaid cancellation") {
          expect(await service.getCheckoutStatus(token)).toEqual({
            state: "pending",
          });
          expect(await service.cancelUnpaidCheckout(token)).toEqual({
            state: "expired",
          });
          expect(await reservation()).toBeNull();
          expect(createBookingEvent).not.toHaveBeenCalled();
          expect(refund).not.toHaveBeenCalled();
          expect(await emailRows()).toHaveLength(0);
          return;
        }

        if (scenario === "unpaid expiration") {
          phase = "expired";
          await makePaymentPollDue();
          await service.recoverDueOperations();
          expect(await service.getCheckoutStatus(token)).toEqual({
            state: "expired",
          });
          expect(await reservation()).toBeNull();
          expect(createBookingEvent).not.toHaveBeenCalled();
          expect(refund).not.toHaveBeenCalled();
          expect(await emailRows()).toHaveLength(0);
          return;
        }

        if (scenario === "trial expires after checkout") {
          await mongoService.user.updateOne(
            { _id: userId },
            { $set: { "meetPaymentTrial.endsAt": new Date(Date.now() - 1) } },
          );
          expect((await service.getPublicPage(slug)).paidBookingsPaused).toBe(
            true,
          );
          await expect(
            service.beginPaidCheckout(slug, {
              ...paidInput,
              slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
              token: generateCancelToken(),
              answers,
            }),
          ).rejects.toMatchObject({ bookingCode: "PAYMENT_UNAVAILABLE" });
          await expect(
            service.getSlots(slug, {
              start: `${BOOKING_MONDAY}T00:00:00.000Z`,
              end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
              timeZone: "UTC",
              meetingTypeId: "free-type",
            }),
          ).resolves.toMatchObject({ bookable: true });
        }

        if (scenario === "missing webhook while paused") {
          enabled.mockReturnValue(false);
          await expect(
            service.beginPaidCheckout(slug, {
              ...paidInput,
              slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
              token: generateCancelToken(),
              answers,
            }),
          ).rejects.toMatchObject({ bookingCode: "PAYMENT_UNAVAILABLE" });
        }

        if (scenario === "unavailable")
          getAvailability.mockResolvedValue(busyResponse(false));
        if (scenario === "time off added") {
          const current = await bookingPageRepository.findBySlug(slug);
          if (!current) throw new Error("Expected a page fixture");
          const { _id, userId, createdAt, updatedAt, ...latest } = current;
          await bookingPageRepository.upsertByUserId(userId, {
            ...latest,
            timeOff: [{ start: BOOKING_MONDAY, end: BOOKING_MONDAY }],
          });
          await expect(
            service.beginPaidCheckout(slug, {
              slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
              guestName: "Grace Hopper",
              guestEmail: "grace@example.com",
              guestTimeZone: "UTC",
              durationMinutes: 30,
              meetingTypeId: "default",
              token: generateCancelToken(),
              expectedPrice: price,
              answers,
            }),
          ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
        }
        phase = "complete";
        const event = {
          type: "checkout.session.completed",
          account,
          livemode: false,
          data: { object: stripeSession() },
        } as Stripe.Event;
        if (scenario === "missing webhook while paused") {
          // The settlement worker must complete an existing payment even
          // when no webhook arrives and new paid checkouts are paused.
          await makePaymentPollDue();
          await service.recoverDueOperations();
          expect((await service.getCheckoutStatus(token)).state).toBe("booked");
          expect(createBookingEvent).toHaveBeenCalledTimes(1);
        } else {
          await Promise.all([
            applyMeetConnectEvent(event),
            applyMeetConnectEvent(event),
          ]);
          await service.recoverDueOperations();
        }
        await applyMeetConnectEvent(event);
        await service.recoverDueOperations();
        await service.recoverDueOperations();
        if (scenario === "unavailable" || scenario === "time off added") {
          expect(await reservation()).toBeNull();
          expect(createBookingEvent).not.toHaveBeenCalled();
          expect(await emailRows()).toHaveLength(0);
          expect(await service.getCheckoutStatus(token)).toEqual({
            state: "refunded",
          });
          expect(refund).toHaveBeenCalledTimes(1);
          expect(refund).toHaveBeenCalledWith(
            account,
            hold._id.toHexString(),
            "pi_CompassFixture",
          );
        } else {
          expect(await reservation()).toMatchObject({
            status: "confirmed",
            answers: expectedAnswers,
          });
          expect(createBookingEvent).toHaveBeenCalledTimes(1);
          const rows = await emailRows();
          for (const step of ["booked", "reminder", "host-reminder"]) {
            expect(rows.filter((row) => row.stepKey === step)).toHaveLength(1);
          }
          expect((await service.getCheckoutStatus(token)).state).toBe("booked");
          await service.cancelReservationForHostDeletedEvent(hold.eventId);
          await service.recoverDueOperations();
          expect((await reservation())?.status).toBe("cancelled");
          expect(refund).not.toHaveBeenCalled();
        }
      } finally {
        gateway.mockRestore();
        enabled.mockRestore();
        CONFIG.MEET_STRIPE_PAYMENT_CONFIGURATION = config;
        CONFIG.EMAIL_PROVIDER = emailProvider;
        CONFIG.BOOKING_HOST_EMAIL_ENABLED = hostEmailEnabled;
      }
    },
  );

  it("shows guests the Compass line unless a paid host removed it", async () => {
    const { slug, userId, pageId } = await enableBookingPage();
    expect((await service.getPublicPage(slug)).showAttribution).toBe(true);

    await mongoService.bookingPage.updateOne(
      { _id: pageId },
      { $set: { hideInviteAttribution: true } },
    );
    // A free host's hidden choice does not count: the line stays.
    expect((await service.getPublicPage(slug)).showAttribution).toBe(true);

    await mongoService.user.updateOne(
      { _id: userId },
      { $set: { "billing.subscriptionStatus": "active" } },
    );
    expect((await service.getPublicPage(slug)).showAttribution).toBe(false);

    const response = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const reservation = await service.getPublicReservation(
      new ObjectId(response.reservationId),
      guestReadToken(response.cancelUrl),
    );
    expect(reservation.showAttribution).toBe(false);
  });

  it("puts the page location on the event and skips the video link", async () => {
    const { slug } = await enableBookingPage("Host User", {
      meetingLocation: "12 Main St",
    });

    const publicPage = await service.getPublicPage(slug);
    expect(publicPage.meetingLocation).toBe("12 Main St");
    expect(publicPage.conference).toBe("none");

    const response = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(
      (createBookingEvent.mock.calls as unknown[][])[0]?.[1],
    ).toMatchObject({ location: "12 Main St", createConference: false });
    const reservation = await service.getPublicReservation(
      new ObjectId(response.reservationId),
      guestReadToken(response.cancelUrl),
    );
    expect(reservation.meetingLocation).toBe("12 Main St");
    expect(reservation.meetLink).toBeNull();
  });

  it("confirms at the pinned duration and calls createBookingEvent once", async () => {
    const { slug } = await enableBookingPage();
    const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z` as DateTime;

    const response = await service.createReservation(slug, {
      slotStart,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(createBookingEvent).toHaveBeenCalledTimes(1);
    expect(
      (createBookingEvent.mock.calls as unknown[][])[0]?.[1],
    ).toMatchObject({
      start: slotStart,
      end: `${BOOKING_MONDAY}T10:30:00.000Z`,
    });
    expect(response.slotStart).toBe(slotStart);
    expect(response.slotEnd).toBe(
      `${BOOKING_MONDAY}T10:30:00.000Z` as DateTime,
    );
  });

  it("rejects confirm when pinned duration does not match the page", async () => {
    const { slug, userId, calendarId } = await enableBookingPage();
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendarId,
        blockingCalendarIds: [calendarId],
        durationMinutes: 45,
      }),
    );

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({
      bookingCode: "SLOT_UNAVAILABLE",
      statusCode: Status.CONFLICT,
    });
    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("rejects confirm extra keys before creating an event", async () => {
    const { slug, userId } = await enableBookingPage();
    await mongoService.user.updateOne(
      { _id: userId },
      { $unset: { emailConfirmedAt: "", google: "", identities: "" } },
    );

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
        extra: true,
      }),
    ).rejects.toThrow();
    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("rejects confirm when bookable is false without creating an event", async () => {
    const { slug, userId } = await enableBookingPage();
    await mongoService.user.updateOne(
      { _id: userId },
      { $unset: { emailConfirmedAt: "", google: "", identities: "" } },
    );
    getAvailability.mockImplementation(async () => busyResponse(false));

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });

    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("rejects confirm when the host cannot write and submits no create command", async () => {
    const { slug, userId } = await enableBookingPage();
    await mongoService.user.updateOne(
      { _id: userId },
      { $unset: { emailConfirmedAt: "", google: "", identities: "" } },
    );
    spyOn(billingGuard, "assertBillingAllowsWrites").mockRejectedValue(
      eventMutationError(
        "BILLING_REQUIRED",
        "A paid subscription is required to make changes",
      ),
    );

    const error = await service
      .createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      })
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      bookingCode: "SLOT_UNAVAILABLE",
      message: "This page is not accepting meetings.",
    });
    expect(JSON.stringify(error)).not.toMatch(
      /billing|plan|payment|paid|subscription/i,
    );
    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("returns unbookable slots when the host cannot write", async () => {
    const { slug, userId } = await enableBookingPage();
    await mongoService.user.updateOne(
      { _id: userId },
      { $unset: { emailConfirmedAt: "", google: "", identities: "" } },
    );
    spyOn(billingGuard, "assertBillingAllowsWrites").mockRejectedValue(
      eventMutationError(
        "BILLING_REQUIRED",
        "A paid subscription is required to make changes",
      ),
    );

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(response).toEqual({ slots: [], bookable: false });
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it("rejects public page GET when the host cannot write without billing wording", async () => {
    const { slug, userId } = await enableBookingPage();
    await mongoService.user.updateOne(
      { _id: userId },
      { $unset: { emailConfirmedAt: "", google: "", identities: "" } },
    );
    spyOn(billingGuard, "assertBillingAllowsWrites").mockRejectedValue(
      eventMutationError(
        "BILLING_REQUIRED",
        "A paid subscription is required to make changes",
      ),
    );

    const error = await service
      .getPublicPage(slug)
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      bookingCode: "SLOT_UNAVAILABLE",
      message: "This page is not accepting meetings.",
    });
    expect(JSON.stringify(error)).not.toMatch(
      /billing|plan|payment|paid|subscription/i,
    );
  });

  it("keeps every meeting type bookable after a verified host downgrades", async () => {
    const { slug } = await enableBookingPage("Verified host", {
      meetingTypes: [
        { id: "intro", label: "Intro call", durationMinutes: 30 },
        { id: "followup", label: "Follow-up", durationMinutes: 45 },
      ],
    });
    spyOn(billingGuard, "assertBillingAllowsWrites").mockRejectedValue(
      eventMutationError("BILLING_REQUIRED", "Calendar is read-only"),
    );

    expect(
      (await service.getPublicPage(slug)).meetingTypes?.map(({ id }) => id),
    ).toEqual(["intro", "followup"]);
    const range = {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    };
    await expect(
      service.getSlots(slug, { ...range, meetingTypeId: "followup" }),
    ).resolves.toMatchObject({ bookable: true });
    await expect(
      service.getSlots(slug, { ...range, meetingTypeId: "intro" }),
    ).resolves.toMatchObject({ bookable: true });
  });

  it("stops paid sessions, not free ones, when the host is off Compass Pro", async () => {
    const price = { amountMinor: 5000, currency: "usd" } as const;
    const { slug } = await enableBookingPage("Downgraded paid host");
    const page = await bookingPageRepository.findBySlug(slug);
    if (!page) throw new Error("Expected a page fixture");
    const { _id, userId, createdAt, updatedAt, ...fields } = page;
    await bookingPageRepository.upsertByUserId(userId, {
      ...fields,
      stripeMerchantId: "acct_CompassFixture",
      meetingTypes: [
        { id: "intro", label: "Free intro", durationMinutes: 30 },
        {
          id: "session",
          label: "Paid session",
          durationMinutes: 60,
          paymentPrice: price,
          cancellationPolicy: "Full refund 24 hours ahead.",
        },
      ],
    });
    const config = CONFIG.MEET_STRIPE_PAYMENT_CONFIGURATION;
    const createCheckout = mock(async () => {
      throw new Error("Checkout must not open");
    });
    const gateway = spyOn(
      meetPaymentConfig,
      "meetStripeGateway",
    ).mockReturnValue({
      hostCanCharge: async () => true,
      createCheckout,
    } as unknown as NonNullable<
      ReturnType<typeof meetPaymentConfig.meetStripeGateway>
    >);
    const enabled = spyOn(
      meetPaymentConfig,
      "acceptsNewMeetCheckouts",
    ).mockReturnValue(true);
    CONFIG.MEET_STRIPE_PAYMENT_CONFIGURATION = "pmc_CompassFixture";
    spyOn(billingGuard, "assertBillingAllowsWrites").mockRejectedValue(
      eventMutationError("BILLING_REQUIRED", "Calendar is read-only"),
    );
    try {
      const range = {
        start: `${BOOKING_MONDAY}T00:00:00.000Z`,
        end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
        timeZone: "UTC",
      };
      await expect(
        service.getSlots(slug, { ...range, meetingTypeId: "session" }),
      ).resolves.toMatchObject({ slots: [], bookable: false });
      await expect(
        service.getSlots(slug, { ...range, meetingTypeId: "intro" }),
      ).resolves.toMatchObject({ bookable: true });
      await expect(
        service.beginPaidCheckout(slug, {
          slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
          guestName: "Ada Lovelace",
          guestEmail: "ada@example.com",
          guestTimeZone: "UTC",
          durationMinutes: 60,
          meetingTypeId: "session",
          token: generateCancelToken(),
          expectedPrice: price,
        }),
      ).rejects.toMatchObject({ bookingCode: "PAYMENT_UNAVAILABLE" });
      expect(createCheckout).not.toHaveBeenCalled();
      expect((await service.getHostPageStatus(userId)).bookable).toBe(true);
      // An all-paid page must not promise availability in the host status.
      await bookingPageRepository.upsertByUserId(userId, {
        ...fields,
        stripeMerchantId: "acct_CompassFixture",
        meetingTypes: [
          {
            id: "session",
            label: "Paid session",
            durationMinutes: 60,
            paymentPrice: price,
          },
        ],
        durationMinutes: 60,
      });
      expect(await service.getHostPageStatus(userId)).toEqual({
        bookable: false,
        reasons: [{ kind: "billing", reason: "PAID_MEETINGS_PAUSED" }],
      });
    } finally {
      CONFIG.MEET_STRIPE_PAYMENT_CONFIGURATION = config;
      gateway.mockRestore();
      enabled.mockRestore();
    }
  });

  it("rejects slot not in engine output", async () => {
    const { slug } = await enableBookingPage();
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(true),
      intervals: [
        {
          start: `${BOOKING_MONDAY}T10:00:00.000Z`,
          end: `${BOOKING_MONDAY}T11:00:00.000Z`,
        },
      ],
    }));

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });

    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("returns empty slots with bookable false without leaking busy payloads", async () => {
    const { slug } = await enableBookingPage();
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(false),
      intervals: [
        {
          start: `${BOOKING_MONDAY}T10:00:00.000Z`,
          end: `${BOOKING_MONDAY}T11:00:00.000Z`,
        },
      ],
    }));

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(response).toEqual({ slots: [], bookable: false });
    expect(JSON.stringify(response)).not.toContain("intervals");
  });

  it("logs slug and issueCalendarIds when slots are unbookable", async () => {
    const { slug, userId, calendarId } = await enableBookingPage();
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(false),
      complete: false,
      issues: [{ calendarId, reason: "stale" }],
    }));
    const logSpy = spyOn(publicBookingSlotsLog, "unbookable");

    await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(logSpy).toHaveBeenCalledTimes(1);
    expect((logSpy.mock.calls as unknown[][])[0]?.[0]).toMatchObject({
      slug,
      userId: userId.toString(),
      issueCalendarIds: [calendarId],
    });
  });

  it("reports a stale blocking calendar on host status and keeps slots unbookable", async () => {
    const { userId, slug, calendarId } = await enableBookingPage();
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(false),
      complete: false,
      issues: [{ calendarId, reason: "stale" }],
    }));

    await expect(service.getHostPageStatus(userId)).resolves.toEqual({
      bookable: false,
      reasons: [
        {
          kind: "calendar",
          reason: "stale",
          calendarId: calendarId as CalendarId,
        },
      ],
    });
    await expect(
      service.getSlots(slug, {
        start: `${BOOKING_MONDAY}T00:00:00.000Z`,
        end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
        timeZone: "UTC",
      }),
    ).resolves.toEqual({ slots: [], bookable: false });
  });

  it("reports an actionRequired connection on host status", async () => {
    const { userId } = await enableBookingPage();
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(false),
      connections: [
        {
          connectionId: new ObjectId().toString(),
          state: "actionRequired",
          lastSyncedAt: null,
          lastHealthyAt: null,
        },
      ],
    }));

    await expect(service.getHostPageStatus(userId)).resolves.toEqual({
      bookable: false,
      reasons: [
        {
          kind: "connection",
          reason: "actionRequired",
          connectionState: "actionRequired",
        },
      ],
    });
  });

  it("hides guest slots when a healthy blocker cannot mask a disconnected destination", async () => {
    const userId = await createNamedUser("Split Account Host");
    const destConnection = healthyConnection();
    const blockerConnection = healthyConnection();
    const destCalendar = {
      ...writableCalendar(),
      connectionId: destConnection.id,
    };
    const blockerCalendar = {
      ...writableCalendar(),
      connectionId: blockerConnection.id,
      capabilities: {
        canReadEvents: true,
        canWriteEvents: false,
        canReadBusy: true,
        canInviteAttendees: false,
      },
    };
    mockSyncCatalog(
      [destCalendar, blockerCalendar],
      [destConnection, blockerConnection],
    );
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: destCalendar.id,
        blockingCalendarIds: [blockerCalendar.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";
    const slotQuery = {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    };
    const confirmInput = {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30 as const,
    };

    mockSyncCatalog(
      [destCalendar, blockerCalendar],
      [{ ...destConnection, state: "disconnected" }, blockerConnection],
    );

    await expect(service.getSlots(slug, slotQuery)).resolves.toEqual({
      slots: [],
      bookable: false,
    });
    await expect(
      service.createReservation(slug, confirmInput),
    ).rejects.toMatchObject({
      bookingCode: "SLOT_UNAVAILABLE",
      message: "This page is not accepting meetings.",
    });
    expect(createBookingEvent).not.toHaveBeenCalled();
    await expect(service.getHostPageStatus(userId)).resolves.toEqual({
      bookable: false,
      reasons: [
        {
          kind: "connection",
          reason: "disconnected",
          connectionState: "disconnected",
        },
      ],
    });

    mockSyncCatalog(
      [destCalendar, blockerCalendar],
      [{ ...destConnection, state: "catchingUp" }, blockerConnection],
    );

    getAvailability.mockResolvedValueOnce({
      ...busyResponse(false),
      complete: false,
      issues: [{ calendarId: blockerCalendar.id, reason: "stale" }],
    });
    await expect(service.getSlots(slug, slotQuery)).resolves.toEqual({
      slots: [],
      bookable: false,
    });

    const recovered = await service.getSlots(slug, slotQuery);
    expect(recovered.bookable).toBe(true);
    expect(recovered.slots.length).toBeGreaterThan(0);
    await service.createReservation(slug, confirmInput);
    expect(createBookingEvent).toHaveBeenCalledTimes(1);
  });

  it("hides guest slots when the destination is read-only", async () => {
    const { userId, slug, calendarId } = await enableBookingPage(
      "Read Only Dest Host",
    );
    const destConnection = healthyConnection();
    mockSyncCatalog(
      [
        {
          ...writableCalendar(calendarId),
          connectionId: destConnection.id,
          capabilities: {
            canReadEvents: true,
            canWriteEvents: false,
            canReadBusy: true,
            canInviteAttendees: true,
          },
        },
      ],
      [destConnection],
    );

    await expect(
      service.getSlots(slug, {
        start: `${BOOKING_MONDAY}T00:00:00.000Z`,
        end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
        timeZone: "UTC",
      }),
    ).resolves.toEqual({ slots: [], bookable: false });
    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({
      bookingCode: "SLOT_UNAVAILABLE",
    });
    expect(createBookingEvent).not.toHaveBeenCalled();
    await expect(service.getHostPageStatus(userId)).resolves.toMatchObject({
      bookable: false,
      reasons: [{ kind: "calendar", reason: "notWritable", calendarId }],
    });
  });

  it("keeps disabled-page status when the destination later disconnects", async () => {
    const { userId, calendarId } =
      await enableBookingPage("Disabled Dest Host");
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        enabled: false,
        destinationCalendarId: calendarId,
        blockingCalendarIds: [calendarId],
      }),
    );
    mockSyncCatalog(
      [
        {
          ...writableCalendar(calendarId),
          connectionId: "conn-dest-disabled",
        },
      ],
      [
        {
          ...healthyConnection(),
          id: "conn-dest-disabled",
          state: "disconnected",
        },
      ],
    );

    await expect(service.getHostPageStatus(userId)).resolves.toEqual({
      bookable: true,
      reasons: [],
    });
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it("answers bookable with no reasons for a disabled page", async () => {
    const { userId } = await enableBookingPage("Disabled Host", {
      enabled: false,
    });

    await expect(service.getHostPageStatus(userId)).resolves.toEqual({
      bookable: true,
      reasons: [],
    });
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it("answers bookable with no reasons when the host has no page", async () => {
    const userId = await createNamedUser("No Page Host");

    await expect(service.getHostPageStatus(userId)).resolves.toEqual({
      bookable: true,
      reasons: [],
    });
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it("does not occupy a slot for a needsAction invite", async () => {
    const { slug } = await enableBookingPage();
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(true),
      intervals: [
        {
          start: `${BOOKING_MONDAY}T10:00:00.000Z`,
          end: `${BOOKING_MONDAY}T11:00:00.000Z`,
          hostIsOrganizer: false,
          hostResponseStatus: "needsAction",
        },
      ],
    }));

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(
      response.slots.some(
        (slot) =>
          Date.parse(slot.slotStart) ===
          Date.parse(`${BOOKING_MONDAY}T10:00:00.000Z`),
      ),
    ).toBe(true);
  });

  it("occupies a slot when the host organized the busy interval", async () => {
    const { slug } = await enableBookingPage();
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(true),
      intervals: [
        {
          start: `${BOOKING_MONDAY}T10:00:00.000Z`,
          end: `${BOOKING_MONDAY}T11:00:00.000Z`,
          hostIsOrganizer: true,
          hostResponseStatus: null,
        },
      ],
    }));

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(
      response.slots.some(
        (slot) =>
          Date.parse(slot.slotStart) ===
          Date.parse(`${BOOKING_MONDAY}T10:00:00.000Z`),
      ),
    ).toBe(false);
  });

  it("occupies a Compass-local busy interval and fail-closes confirmation", async () => {
    const userId = await createNamedUser("Compass Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    await calendarService.ensureLocalCalendar(userId);
    const localCalendar = await calendarService.getLocalCalendar(userId);
    if (!localCalendar) {
      throw new Error("expected Compass-local calendar after user create");
    }
    const localId = localCalendar._id.toHexString();
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id, localId],
      }),
    );
    const slug = "slug" in page ? page.slug : "";

    getAvailability.mockImplementation(async (_userId, query) => {
      expect(query.calendarIds).toEqual(
        expect.arrayContaining([calendar.id, localId]),
      );
      return {
        ...busyResponse(true),
        intervals: [
          {
            start: `${BOOKING_MONDAY}T10:00:00.000Z`,
            end: `${BOOKING_MONDAY}T11:00:00.000Z`,
            hostIsOrganizer: true,
            hostResponseStatus: null,
          },
        ],
      };
    });

    const slots = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });
    expect(
      slots.slots.some(
        (slot) =>
          Date.parse(slot.slotStart) ===
          Date.parse(`${BOOKING_MONDAY}T10:00:00.000Z`),
      ),
    ).toBe(false);

    getAvailability.mockImplementation(async (_userId, query) => {
      expect(query.calendarIds).toEqual(
        expect.arrayContaining([calendar.id, localId]),
      );
      return busyResponse(false);
    });

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T12:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("does not expose removed public page fields", async () => {
    const { slug } = await enableBookingPage("Public Host");

    const page = await service.getPublicPage(slug);

    expect(page).not.toHaveProperty("welcomeText");
    expect(page).not.toHaveProperty("dateOverrides");
  });

  it("carries createsGoogleMeet true when the destination can mint Meet", async () => {
    const { slug } = await enableBookingPage();
    const page = await service.getPublicPage(slug);
    expect(page.createsGoogleMeet).toBe(true);
    expect(page.conference).toBe("meet");
  });

  it("carries createsGoogleMeet false when the destination cannot mint Meet", async () => {
    const userId = await createNamedUser("No Meet Host");
    const calendar = { ...writableCalendar(), createsGoogleMeet: false };
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";

    const publicPage = await service.getPublicPage(slug);
    expect(publicPage.createsGoogleMeet).toBe(false);
    expect(publicPage.conference).toBe("none");

    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const publicReservation = await service.getPublicReservation(
      new ObjectId(created.reservationId),
      guestReadToken(created.cancelUrl),
    );
    expect(publicReservation.createsGoogleMeet).toBe(false);
    expect(publicReservation.conference).toBe("none");
  });

  it("books through an Apple destination without a conference link", async () => {
    const userId = await createNamedUser("Apple Host");
    const calendar = writableCalendar();
    const connection = appleConnection();
    mockHealthySync([calendar], connection);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";

    const publicPage = await service.getPublicPage(slug);
    expect(publicPage.createsGoogleMeet).toBe(false);
    expect(publicPage.conference).toBe("none");

    const submitCommand = mock(async () => confirmedCommandSubmit());
    spyOn(calendarService, "getLocalCalendar").mockResolvedValue(null);
    const bookingService = new PublicBookingService(
      new CalendarBookingService({
        queryBusyAvailability: mock(async () => ({
          ok: true as const,
          value: busyResponse(true),
        })),
        submitCommand,
      } as unknown as SyncServiceClient),
    );

    const created = await bookingService.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "Zoom: https://example.com/meet",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(submitCommand).toHaveBeenCalledTimes(1);
    const input = createInputFrom(submitCommand);
    expect(input.createConference).toBe(false);
    expect(input.content.conference).toBeNull();
    expect(input.content.description).toContain(
      "Zoom: https://example.com/meet",
    );

    const publicReservation = await bookingService.getPublicReservation(
      new ObjectId(created.reservationId),
      guestReadToken(created.cancelUrl),
    );
    expect(publicReservation.createsGoogleMeet).toBe(false);
    expect(publicReservation.conference).toBe("none");
  });

  it("books through a Microsoft destination with Teams conferencing", async () => {
    const userId = await createNamedUser("Teams Host");
    const calendar = writableCalendar();
    const connection = microsoftConnection(true);
    mockHealthySync([calendar], connection);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";

    const publicPage = await service.getPublicPage(slug);
    expect(publicPage.createsGoogleMeet).toBe(false);
    expect(publicPage.conference).toBe("teams");

    const submitCommand = mock(async () => confirmedCommandSubmit());
    spyOn(calendarService, "getLocalCalendar").mockResolvedValue(null);
    const bookingService = new PublicBookingService(
      new CalendarBookingService({
        queryBusyAvailability: mock(async () => ({
          ok: true as const,
          value: busyResponse(true),
        })),
        submitCommand,
      } as unknown as SyncServiceClient),
    );

    const created = await bookingService.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(submitCommand).toHaveBeenCalledTimes(1);
    const input = createInputFrom(submitCommand);
    expect(input.createConference).toBe(true);
    expect(input.content.conference).toBeNull();

    const publicReservation = await bookingService.getPublicReservation(
      new ObjectId(created.reservationId),
      guestReadToken(created.cancelUrl),
    );
    expect(publicReservation.conference).toBe("teams");
  });

  it("gives each booking its own Zoom meeting when the host connected Zoom", async () => {
    const userId = await createNamedUser("Zoom Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";
    const joinUrl = "https://us02web.zoom.us/j/123456789";
    const usesZoom = spyOn(zoomService, "usesZoom").mockResolvedValue(true);
    const createMeeting = spyOn(zoomService, "createMeeting").mockResolvedValue(
      { meetingId: "123456789", joinUrl },
    );
    const deleteMeeting = spyOn(zoomService, "deleteMeeting").mockResolvedValue(
      undefined,
    );
    syncSpies.push(usesZoom, createMeeting, deleteMeeting);

    const publicPage = await service.getPublicPage(slug);
    expect(publicPage.conference).toBe("zoom");

    const submitCommand = mock(async () => confirmedCommandSubmit());
    spyOn(calendarService, "getLocalCalendar").mockResolvedValue(null);
    const bookingService = new PublicBookingService(
      new CalendarBookingService({
        queryBusyAvailability: mock(async () => ({
          ok: true as const,
          value: busyResponse(true),
        })),
        submitCommand,
      } as unknown as SyncServiceClient),
    );

    const created = await bookingService.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(createMeeting).toHaveBeenCalledTimes(1);
    expect(createMeeting.mock.calls[0]?.[1]).toMatchObject({
      durationMinutes: 30,
      start: new Date(`${BOOKING_MONDAY}T10:00:00.000Z`),
    });
    const input = createInputFrom(submitCommand);
    expect(input.createConference).toBe(false);
    expect(input.content.location).toBe(joinUrl);
    expect(input.content.description).toContain(joinUrl);

    const reservationId = new ObjectId(created.reservationId);
    const publicReservation = await bookingService.getPublicReservation(
      reservationId,
      guestReadToken(created.cancelUrl),
    );
    expect(publicReservation.conference).toBe("zoom");
    expect(publicReservation.meetLink).toBe(joinUrl);

    await bookingService.cancelReservation(reservationId, {
      token: new URL(created.cancelUrl).searchParams.get("token"),
    });
    expect(deleteMeeting).toHaveBeenCalledWith(userId, "123456789");
  });

  it("books through a Microsoft destination without Teams conferencing", async () => {
    const userId = await createNamedUser("No Teams Host");
    const calendar = writableCalendar();
    const connection = microsoftConnection(false);
    mockHealthySync([calendar], connection);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";

    const publicPage = await service.getPublicPage(slug);
    expect(publicPage.conference).toBe("none");

    const submitCommand = mock(async () => confirmedCommandSubmit());
    spyOn(calendarService, "getLocalCalendar").mockResolvedValue(null);
    const bookingService = new PublicBookingService(
      new CalendarBookingService({
        queryBusyAvailability: mock(async () => ({
          ok: true as const,
          value: busyResponse(true),
        })),
        submitCommand,
      } as unknown as SyncServiceClient),
    );

    await bookingService.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(submitCommand).toHaveBeenCalledTimes(1);
    const input = createInputFrom(submitCommand);
    expect(input.createConference).toBe(false);
    expect(input.content.conference).toBeNull();
  });

  it("clamps a requested window that extends past the host horizon", async () => {
    const userId = await createNamedUser("Short Horizon Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
        maxHorizonDays: 7,
      }),
    );
    const slug = "slug" in page ? page.slug : "";
    const start = new Date();
    const end = new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000);

    const response = await service.getSlots(slug, {
      start: start.toISOString(),
      end: end.toISOString(),
      timeZone: "UTC",
    });

    expect(response.bookable).toBe(true);
    const horizonMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
    for (const slot of response.slots) {
      expect(Date.parse(slot.slotStart)).toBeLessThan(horizonMs + 1000);
    }
    const availabilityQuery = (
      getAvailability.mock.calls as unknown[][]
    )[0]![1] as {
      end: string;
    };
    expect(Date.parse(availabilityQuery.end)).toBeLessThanOrEqual(
      horizonMs + 2000,
    );
  });

  it("accepts a month-length slot window within the existing 60-day cap", async () => {
    const { slug } = await enableBookingPage();
    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${utcDatePlusDays(BOOKING_MONDAY, 31)}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(response.bookable).toBe(true);
    expect(Array.isArray(response.slots)).toBe(true);
  });

  it("still rejects a slot window whose end is not after start", async () => {
    const { slug } = await enableBookingPage();

    await expect(
      service.getSlots(slug, {
        start: `${BOOKING_TUESDAY}T00:00:00.000Z`,
        end: `${BOOKING_MONDAY}T00:00:00.000Z`,
        timeZone: "UTC",
      }),
    ).rejects.toMatchObject({ bookingCode: "INVALID_INPUT" });
  });

  it("cancels idempotently", async () => {
    const { slug } = await enableBookingPage();
    const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z`;
    const created = await service.createReservation(slug, {
      slotStart,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    const token = new URL(created.cancelUrl).searchParams.get("token");
    expect(token).toBeTruthy();

    const reservationId = new ObjectId(created.reservationId);
    await service.cancelReservation(reservationId, { token });
    await expect(
      service.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });

    expect(deleteBookingEvent).toHaveBeenCalledTimes(1);
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.status).toBe("cancelled");
  });

  it("keeps the guest's cancel reason on the reservation", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);

    await service.cancelReservation(reservationId, {
      token,
      reason: "  Something came up  ",
    });

    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.status).toBe("cancelled");
    expect(stored?.cancelReason).toBe("Something came up");
  });

  it("lists upcoming host reservations only for the page owner", async () => {
    const { slug, userId } = await enableBookingPage();
    const rivalId = await createNamedUser("Rival Host");
    const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z`;
    await service.createReservation(slug, {
      slotStart,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    await expect(
      service.listHostUpcomingReservations(userId, slug),
    ).resolves.toMatchObject({
      reservations: [
        expect.objectContaining({
          guestName: "Ada Lovelace",
          guestEmail: "ada@example.com",
          durationMinutes: 30,
        }),
      ],
    });

    await expect(
      service.listHostUpcomingReservations(rivalId, slug),
    ).rejects.toMatchObject({ bookingCode: "PAGE_NOT_FOUND" });
  });

  it("returns an empty upcoming list for the owner with no bookings", async () => {
    const { slug, userId } = await enableBookingPage();
    await expect(
      service.listHostUpcomingReservations(userId, slug),
    ).resolves.toEqual({ reservations: [] });
  });

  it("cancels through the owner meet page path", async () => {
    const { slug, userId } = await enableBookingPage();
    const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z`;
    const created = await service.createReservation(slug, {
      slotStart,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const reservationId = new ObjectId(created.reservationId);
    deleteBookingEvent.mockClear();

    await service.cancelReservationForPageOwner(userId, slug, reservationId);

    expect(deleteBookingEvent).toHaveBeenCalledTimes(1);
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.status).toBe("cancelled");
  });

  it("marks cancelling before delete so a failed provider delete does not keep the slot", async () => {
    const { slug } = await enableBookingPage();
    const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z`;
    const created = await service.createReservation(slug, {
      slotStart,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    expect(token).toBeTruthy();
    const reservationId = new ObjectId(created.reservationId);

    deleteBookingEvent.mockImplementation(async () => {
      throw new BaseError(
        "SYNC_UNAVAILABLE",
        "could not delete the booking event",
        Status.SERVICE_UNAVAILABLE,
        true,
      );
    });

    await expect(
      service.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ result: "SYNC_UNAVAILABLE" });
    expect(deleteBookingEvent).toHaveBeenCalledTimes(1);
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.status).toBe("cancelling");
    expect(stored?.calendarEventId).toBeTruthy();

    const retry = await service.createReservation(slug, {
      slotStart,
      guestName: "Grace Hopper",
      guestEmail: "grace@example.com",
      guestTimeZone: "America/New_York",
      durationMinutes: 30,
    });
    expect(retry.reservationId).toBeTruthy();

    deleteBookingEvent.mockImplementation(async () => undefined);
    await service.cancelReservation(reservationId, { token });
    expect(deleteBookingEvent).toHaveBeenCalledTimes(2);
    const afterRetry =
      await bookingReservationRepository.findById(reservationId);
    expect(afterRetry?.status).toBe("cancelled");
    expect(afterRetry?.calendarEventId).toBeNull();
  });

  const publicServiceWithSubmit = (submitCommand: ReturnType<typeof mock>) => {
    spyOn(calendarService, "getLocalCalendar").mockResolvedValue(null);
    return new PublicBookingService(
      new CalendarBookingService({
        queryBusyAvailability: mock(async () => ({
          ok: true as const,
          value: busyResponse(true),
        })),
        submitCommand,
      } as unknown as SyncServiceClient),
    );
  };

  it("does not insert a reservation when Sync reports a failed create outcome", async () => {
    const { slug, pageId } = await enableBookingPage();
    const submitCommand = mock(async () =>
      commandSubmitOk({
        state: "failed",
        failureReason: "permanentProviderError",
      }),
    );
    const bookingService = publicServiceWithSubmit(submitCommand);
    const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z`;

    await expect(
      bookingService.createReservation(slug, {
        slotStart,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ mutationCode: "PROVIDER_FAILURE" });
    expect(submitCommand).toHaveBeenCalledTimes(1);

    const overlapping =
      await bookingReservationRepository.listConfirmedOverlapping(
        pageId,
        new Date(slotStart),
        new Date(`${BOOKING_MONDAY}T10:30:00.000Z`),
      );
    expect(overlapping).toEqual([]);
  });

  it("keeps calendarEventId when Sync reports a non-confirmed delete", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    const submitCommand = mock(async () =>
      commandSubmitOk({ state: "pending" }),
    );
    const bookingService = publicServiceWithSubmit(submitCommand);

    await expect(
      bookingService.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ mutationCode: "SYNC_UNAVAILABLE" });
    expect(submitCommand).toHaveBeenCalledTimes(1);

    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.status).toBe("cancelling");
    expect(stored?.calendarEventId).toBeTruthy();
  });

  it("rejects an expired cancel token at slotEnd with RESERVATION_NOT_FOUND", async () => {
    const { pageId } = await enableBookingPage();
    const token = generateCancelToken();
    const reservationId = new ObjectId();
    await bookingReservationRepository.insert({
      _id: reservationId,
      pageId,
      slotStart: new Date("2025-09-07T10:00:00.000Z"),
      slotEnd: new Date("2025-09-07T10:30:00.000Z"),
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: null,
      guestTimeZone: "UTC" as TimeZone,
      status: "confirmed",
      calendarEventId: "past-evt",
      cancelTokenHash: hashCancelToken(token),
    });

    await expect(
      service.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
    expect(deleteBookingEvent).not.toHaveBeenCalled();
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.status).toBe("confirmed");
  });

  it("returns minimal public reservation details", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "secret notes",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    const publicReservation = await service.getPublicReservation(
      new ObjectId(created.reservationId),
      guestReadToken(created.cancelUrl),
    );

    expect(publicReservation).toEqual({
      slotStart: created.slotStart,
      guestTimeZone: "Europe/London" as TimeZone,
      durationMinutes: 30,
      hostDisplayName: "Host User",
      status: "confirmed",
      bookingSlug: slug,
      guestName: "Ada Lovelace",
      notes: "secret notes",
      guestQuestion: null,
      meetingLocation: null,
      afterBookingUrl: null,
      createsGoogleMeet: true,
      conference: "meet",
      meetLink: null,
      meetingTypeLabel: "30 min meeting",
      showAttribution: true,
    });
    expect(publicReservation).not.toHaveProperty("guestEmail");
    expect(publicReservation).not.toHaveProperty("cancelUrl");
    expect(publicReservation).not.toHaveProperty("rescheduleUrl");
  });

  it("returns the event's Meet link once the provider has added it", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "UTC",
      durationMinutes: 30,
    });
    const reservation = await bookingReservationRepository.findById(
      new ObjectId(created.reservationId),
    );
    const meetLink = "https://meet.google.com/abc-defg-hij";
    syncSpies.push(
      spyOn(
        syncServiceFactory.getSyncServiceClient(),
        "listFullEvents",
      ).mockResolvedValue({
        ok: true,
        value: {
          instances: [
            {
              eventId: reservation?.calendarEventId,
              content: { conference: { url: meetLink, label: "Meet" } },
            },
          ],
          nextCursor: null,
        },
      } as never),
    );

    const publicReservation = await service.getPublicReservation(
      new ObjectId(created.reservationId),
      guestReadToken(created.cancelUrl),
    );

    expect(publicReservation.meetLink).toBe(meetLink);
  });

  it("returns the booked slot duration after the host changes page duration", async () => {
    const { slug, userId, calendarId } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "secret notes",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendarId,
        blockingCalendarIds: [calendarId],
        durationMinutes: 45,
      }),
    );

    const publicReservation = await service.getPublicReservation(
      new ObjectId(created.reservationId),
      guestReadToken(created.cancelUrl),
    );
    expect(publicReservation.durationMinutes).toBe(30);
  });

  it("returns cancelled status without leaking guest contact", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    await service.cancelReservation(new ObjectId(created.reservationId), {
      token,
    });

    const publicReservation = await service.getPublicReservation(
      new ObjectId(created.reservationId),
      guestReadToken(created.cancelUrl),
    );
    expect(publicReservation.status).toBe("cancelled");
    expect(publicReservation).not.toHaveProperty("guestEmail");
  });

  it("throws not found for an unknown reservation", async () => {
    await expect(
      service.getPublicReservation(new ObjectId(), generateCancelToken()),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
  });

  it("throws not found when the guest read token is missing or wrong", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const reservationId = new ObjectId(created.reservationId);
    const token = guestReadToken(created.cancelUrl);

    await expect(
      service.getPublicReservation(reservationId, generateCancelToken()),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
    await expect(
      service.getPublicReservation(reservationId, token),
    ).resolves.toBeDefined();
  });

  it("still returns slots when the page already has a confirmed reservation", async () => {
    const { slug } = await enableBookingPage();
    const booked = `${BOOKING_MONDAY}T10:00:00.000Z`;
    await service.createReservation(slug, {
      slotStart: booked,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(response.bookable).toBe(true);
    expect(response.slots.length).toBeGreaterThan(0);
    expect(response.slots.map((slot) => slot.slotStart)).not.toContain(booked);
  });

  it("returns the same slot set for two different guest timeZone values", async () => {
    const { slug } = await enableBookingPage();
    const window = {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
    };

    const utc = await service.getSlots(slug, {
      ...window,
      timeZone: "UTC",
    });
    const tokyo = await service.getSlots(slug, {
      ...window,
      timeZone: "Asia/Tokyo",
    });

    expect(utc.bookable).toBe(true);
    expect(utc.slots.length).toBeGreaterThan(0);
    expect(tokyo).toEqual(utc);
  });

  it("lists no spring-forward gap slots and rejects confirming the normalized instant", async () => {
    setSystemTime(new Date("2026-03-01T12:00:00.000Z"));
    try {
      const { slug } = await enableBookingPage("Dst Host", {
        timeZone: "America/New_York",
        weeklyAvailability: [{ weekday: 7, start: "02:00", end: "02:30" }],
      });
      const listed = await service.getSlots(slug, {
        start: "2026-03-08T05:00:00.000Z",
        end: "2026-03-09T08:00:00.000Z",
        timeZone: "America/New_York",
      });
      expect(listed).toEqual({ bookable: true, slots: [] });

      await expect(
        service.createReservation(slug, {
          slotStart: "2026-03-08T07:00:00.000Z",
          guestName: "Ada Lovelace",
          guestEmail: "ada@example.com",
          guestTimeZone: "America/New_York",
          durationMinutes: 30,
        }),
      ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
      expect(createBookingEvent).not.toHaveBeenCalled();
    } finally {
      setSystemTime(new Date("2026-09-07T08:00:00.000Z"));
    }
  });

  it("lists and confirms the same pinned instants around the spring-forward gap", async () => {
    setSystemTime(new Date("2026-03-01T12:00:00.000Z"));
    try {
      const { slug } = await enableBookingPage("Dst Host", {
        timeZone: "America/New_York",
        weeklyAvailability: [{ weekday: 7, start: "01:00", end: "04:00" }],
      });
      const listed = await service.getSlots(slug, {
        start: "2026-03-08T05:00:00.000Z",
        end: "2026-03-09T08:00:00.000Z",
        timeZone: "America/Denver",
      });
      expect(listed.slots.map((slot) => slot.slotStart)).toEqual([
        "2026-03-08T06:00:00Z",
        "2026-03-08T06:30:00Z",
        "2026-03-08T07:00:00Z",
        "2026-03-08T07:30:00Z",
      ] as DateTime[]);

      const created = await service.createReservation(slug, {
        slotStart: "2026-03-08T06:00:00.000Z",
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "America/Denver",
        durationMinutes: 30,
      });
      expect(created.slotStart).toBe("2026-03-08T06:00:00.000Z" as DateTime);
      expect(createBookingEvent).toHaveBeenCalledTimes(1);
    } finally {
      setSystemTime(new Date("2026-09-07T08:00:00.000Z"));
    }
  });

  it("does not fetch a confirmed reservation far outside the requested window", async () => {
    const { slug, pageId } = await enableBookingPage();
    await seedConfirmedReservation(
      pageId,
      "2025-09-08T10:00:00.000Z",
      "2025-09-08T10:30:00.000Z",
    );
    const listSpy = spyOn(
      bookingReservationRepository,
      "listConfirmedIntervalsByPageId",
    );

    try {
      const response = await service.getSlots(slug, {
        start: `${BOOKING_MONDAY}T00:00:00.000Z`,
        end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
        timeZone: "UTC",
      });

      const fetched = (await listSpy.mock.results[0]?.value) as {
        slotStart: Date;
      }[];
      expect(
        fetched.map((interval) => interval.slotStart.toISOString()),
      ).not.toContain("2025-09-08T10:00:00.000Z");
      expect(response.bookable).toBe(true);
      expect(response.slots.map((slot) => slot.slotStart)).toContain(
        `${BOOKING_MONDAY}T10:00:00Z` as DateTime,
      );
    } finally {
      listSpy.mockRestore();
    }
  });

  it("offers the slot adjacent to a confirmed reservation", async () => {
    const { slug, pageId } = await enableBookingPage("Adjacent Host");
    await seedConfirmedReservation(
      pageId,
      `${BOOKING_MONDAY}T09:00:00.000Z`,
      `${BOOKING_MONDAY}T09:30:00.000Z`,
    );

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T09:30:00.000Z`,
      end: `${BOOKING_MONDAY}T11:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(response.slots.map((slot) => slot.slotStart)).toContain(
      `${BOOKING_MONDAY}T09:30:00Z` as DateTime,
    );
  });

  it("keeps the buffer free around a confirmed reservation", async () => {
    const { slug, pageId } = await enableBookingPage("Buffer Host", {
      meetingBufferMinutes: 15,
    });
    await seedConfirmedReservation(
      pageId,
      `${BOOKING_MONDAY}T10:00:00.000Z`,
      `${BOOKING_MONDAY}T10:30:00.000Z`,
    );

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T09:00:00.000Z`,
      end: `${BOOKING_MONDAY}T12:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(response.slots.map((slot) => slot.slotStart)).toEqual([
      `${BOOKING_MONDAY}T09:00:00Z`,
      `${BOOKING_MONDAY}T11:00:00Z`,
      `${BOOKING_MONDAY}T11:30:00Z`,
    ] as DateTime[]);
    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:30:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "UTC",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
  });

  it("closes a day that reached the daily booking limit", async () => {
    const { slug, pageId } = await enableBookingPage("Limit Host", {
      dailyBookingLimit: 1,
    });
    await seedConfirmedReservation(
      pageId,
      `${BOOKING_MONDAY}T16:00:00.000Z`,
      `${BOOKING_MONDAY}T16:30:00.000Z`,
    );

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T09:00:00.000Z`,
      end: `${BOOKING_MONDAY}T12:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(response.slots).toEqual([]);
    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T09:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "UTC",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
  });

  it("offers and books nothing on a day off", async () => {
    const { slug } = await enableBookingPage("Time Off Host", {
      timeOff: [{ start: BOOKING_MONDAY, end: BOOKING_MONDAY }],
    });

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T09:00:00.000Z`,
      end: `${BOOKING_MONDAY}T12:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(response.slots).toEqual([]);
    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T09:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "UTC",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
  });

  const turnPageOffWithOneTimeLink = async (hostName: string) => {
    const {
      userId,
      slug,
      calendarId: destination,
    } = await enableBookingPage(hostName);
    const { url } = await bookingPageService.createOneTimeLink(userId);
    await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        enabled: false,
        destinationCalendarId: destination,
        blockingCalendarIds: [destination],
      }),
    );
    const oneTimeToken = new URL(url).searchParams.get("once") ?? "";
    return { slug, oneTimeToken, url };
  };

  it("opens an off page through a one-time link until it books once", async () => {
    const { slug, oneTimeToken, url } =
      await turnPageOffWithOneTimeLink("Once Host");
    expect(url).toContain(`/meet/${slug}?once=`);

    await expect(service.getPublicPage(slug)).rejects.toMatchObject({
      bookingCode: "PAGE_NOT_FOUND",
    });
    expect(await service.getPublicPage(slug, oneTimeToken)).toMatchObject({
      enabled: true,
    });
    const slots = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T09:00:00.000Z`,
      end: `${BOOKING_MONDAY}T10:00:00.000Z`,
      timeZone: "UTC",
      oneTimeToken,
    });
    expect(slots.slots.length).toBeGreaterThan(0);

    const booking = {
      slotStart: `${BOOKING_MONDAY}T09:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "UTC",
      durationMinutes: 30,
      oneTimeToken,
    };
    const first = await service.createReservation(slug, booking);
    // A retried confirm still answers with the booking it made.
    expect(await service.createReservation(slug, booking)).toMatchObject({
      reservationId: first.reservationId,
    });

    await expect(
      service.getPublicPage(slug, oneTimeToken),
    ).rejects.toMatchObject({ bookingCode: "ONE_TIME_LINK_USED" });
    await expect(
      service.createReservation(slug, {
        ...booking,
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestEmail: "grace@example.com",
      }),
    ).rejects.toMatchObject({ bookingCode: "ONE_TIME_LINK_USED" });
    expect(createBookingEvent).toHaveBeenCalledTimes(1);
  });

  it("books only inside the times a one-time link offers", async () => {
    const { userId, slug } = await enableBookingPage("Offered Times Host");
    // After the page's weekly hours: offered times replace them.
    const { url } = await bookingPageService.createOneTimeLink(userId, {
      windows: [
        {
          start: `${BOOKING_MONDAY}T18:00:00.000Z`,
          end: `${BOOKING_MONDAY}T19:00:00.000Z`,
        },
      ],
    });
    const link = new URL(url);
    const oneTimeToken = link.searchParams.get("once") ?? "";
    expect(link.searchParams.get("date")).toBe(BOOKING_MONDAY);

    expect(await service.getPublicPage(slug, oneTimeToken)).toMatchObject({
      offeredTimes: true,
    });
    const slots = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
      oneTimeToken,
    });
    expect(slots.slots.map((slot) => slot.slotStart)).toEqual([
      `${BOOKING_MONDAY}T18:00:00Z`,
      `${BOOKING_MONDAY}T18:30:00Z`,
    ] as DateTime[]);

    const booking = {
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "UTC",
      durationMinutes: 30,
      oneTimeToken,
    };
    await expect(
      service.createReservation(slug, {
        ...booking,
        slotStart: `${BOOKING_MONDAY}T09:00:00.000Z`,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
    await expect(
      service.createReservation(slug, {
        ...booking,
        slotStart: `${BOOKING_MONDAY}T18:30:00.000Z`,
      }),
    ).resolves.toMatchObject({ reservationId: expect.any(String) });
  });

  it("keeps offered times bookable over a busy event under them", async () => {
    const { userId, slug } = await enableBookingPage("Placeholder Host");
    const { url } = await bookingPageService.createOneTimeLink(userId, {
      windows: [
        {
          start: `${BOOKING_MONDAY}T18:00:00.000Z`,
          end: `${BOOKING_MONDAY}T19:00:00.000Z`,
        },
      ],
    });
    const oneTimeToken = new URL(url).searchParams.get("once") ?? "";
    // A placeholder event the host left on the calendar under the offer.
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(true),
      intervals: [
        {
          start: `${BOOKING_MONDAY}T17:30:00.000Z`,
          end: `${BOOKING_MONDAY}T19:30:00.000Z`,
        },
      ],
    }));

    const slots = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
      oneTimeToken,
    });
    expect(slots.slots.map((slot) => slot.slotStart)).toEqual([
      `${BOOKING_MONDAY}T18:00:00Z`,
      `${BOOKING_MONDAY}T18:30:00Z`,
    ] as DateTime[]);
    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T18:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "UTC",
        durationMinutes: 30,
        oneTimeToken,
      }),
    ).resolves.toMatchObject({ reservationId: expect.any(String) });
  });

  it("refuses a one-time link whose times end before they start", async () => {
    const { userId } = await enableBookingPage("Backwards Times Host");
    await expect(
      bookingPageService.createOneTimeLink(userId, {
        windows: [
          {
            start: `${BOOKING_MONDAY}T19:00:00.000Z`,
            end: `${BOOKING_MONDAY}T18:00:00.000Z`,
          },
        ],
      }),
    ).rejects.toMatchObject({ bookingCode: "INVALID_INPUT" });
  });

  it("treats an unknown one-time token as a missing page", async () => {
    const { slug } = await turnPageOffWithOneTimeLink("Unknown Once Host");

    await expect(
      service.getPublicPage(slug, "not-a-real-token"),
    ).rejects.toMatchObject({ bookingCode: "PAGE_NOT_FOUND" });
  });

  const threeMeetingTypes = [
    { id: "intro", label: "Intro call", durationMinutes: 30 },
    { id: "deep", label: "Deep dive", durationMinutes: 60 },
    { id: "check", label: "Check-in", durationMinutes: 15 },
  ];

  const slotLengthsMinutes = (
    slots: { slotStart: string; slotEnd: string }[],
  ) =>
    new Set(
      slots.map(
        (slot) =>
          (Date.parse(slot.slotEnd) - Date.parse(slot.slotStart)) / 60_000,
      ),
    );

  it("offers slots at the requested meeting type length", async () => {
    const { slug } = await enableBookingPage("Types Host", {
      meetingTypes: threeMeetingTypes,
    });

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
      meetingTypeId: "deep",
    });

    expect(response.slots.length).toBeGreaterThan(0);
    expect(slotLengthsMinutes(response.slots)).toEqual(new Set([60]));
    expect(response.slots.at(-1)?.slotEnd).toBe(
      `${BOOKING_MONDAY}T17:00:00.000Z` as DateTime,
    );
  });

  it("rejects unknown explicit types for slots and reservation confirmation", async () => {
    const { slug } = await enableBookingPage("Stale Type Host", {
      meetingTypes: threeMeetingTypes,
    });

    await expect(
      service.getSlots(slug, {
        start: `${BOOKING_MONDAY}T00:00:00.000Z`,
        end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
        timeZone: "UTC",
        meetingTypeId: "gone",
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "UTC",
        durationMinutes: 30,
        meetingTypeId: "gone",
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
  });

  it("books a meeting type and keeps its label on the reservation", async () => {
    const { slug } = await enableBookingPage("Book Type Host", {
      meetingTypes: threeMeetingTypes,
    });

    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "UTC",
      durationMinutes: 60,
      meetingTypeId: "deep",
    });

    expect(created.slotEnd).toBe(`${BOOKING_MONDAY}T11:00:00.000Z` as DateTime);
    const stored = await bookingReservationRepository.findById(
      new ObjectId(created.reservationId),
    );
    expect(stored?.meetingTypeId).toBe("deep");
    expect(stored?.meetingTypeLabel).toBe("Deep dive");
    const publicReservation = await service.getPublicReservation(
      new ObjectId(created.reservationId),
      guestReadToken(created.cancelUrl),
    );
    expect(publicReservation.durationMinutes).toBe(60);
    expect(publicReservation.meetingTypeLabel).toBe("Deep dive");
  });

  it("rejects a booking whose duration does not match its meeting type", async () => {
    const { slug } = await enableBookingPage("Mismatch Host", {
      meetingTypes: threeMeetingTypes,
    });

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "UTC",
        durationMinutes: 30,
        meetingTypeId: "deep",
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
  });

  it("blocks the full length of a longer confirmed meeting", async () => {
    const { slug, pageId } = await enableBookingPage("Long Block Host", {
      meetingTypes: threeMeetingTypes,
    });
    await seedConfirmedReservation(
      pageId,
      `${BOOKING_MONDAY}T10:00:00.000Z`,
      `${BOOKING_MONDAY}T11:00:00.000Z`,
    );

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });
    const starts = response.slots.map((slot) => slot.slotStart);

    expect(starts).not.toContain(`${BOOKING_MONDAY}T10:00:00Z` as DateTime);
    expect(starts).not.toContain(`${BOOKING_MONDAY}T10:30:00Z` as DateTime);
    expect(starts).toContain(`${BOOKING_MONDAY}T11:00:00Z` as DateTime);
  });

  it("accepts a reservation directly adjacent to an existing one", async () => {
    const { slug, pageId } = await enableBookingPage("Touching Host");
    await seedConfirmedReservation(
      pageId,
      `${BOOKING_MONDAY}T09:00:00.000Z`,
      `${BOOKING_MONDAY}T09:30:00.000Z`,
    );

    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T09:30:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(created.slotStart).toBe(
      `${BOOKING_MONDAY}T09:30:00.000Z` as DateTime,
    );
    expect(createBookingEvent).toHaveBeenCalledTimes(1);
  });

  it("accepts a second non-overlapping booking on the same page", async () => {
    const { slug } = await enableBookingPage();
    await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    const second = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
      guestName: "Grace Hopper",
      guestEmail: "grace@example.com",
      guestTimeZone: "America/New_York",
      durationMinutes: 30,
    });

    expect(second.reservationId).toBeTruthy();
    expect(createBookingEvent).toHaveBeenCalledTimes(2);
  });

  it("rejects a concurrent overlapping confirm and compensates the event", async () => {
    const { slug, pageId } = await enableBookingPage();
    // Simulate the race: a rival confirms an overlapping adjacent-grid slot
    // after our engine pre-check but before our insert (during the slow
    // calendar call). The unique index cannot catch this (different starts).
    createBookingEvent.mockImplementation(
      async (_userId: string, input: { eventId?: string }) => {
        await seedConfirmedReservation(
          pageId,
          `${BOOKING_MONDAY}T10:15:00.000Z`,
          `${BOOKING_MONDAY}T10:45:00.000Z`,
        );
        return input.eventId ?? "our-evt";
      },
    );

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });

    expect(deleteBookingEvent).toHaveBeenCalledTimes(1);
    const createdEventId = (
      createBookingEvent.mock.calls as unknown as [
        string,
        { eventId?: string },
      ][]
    )[0]?.[1]?.eventId;
    expect(createdEventId).toBeTruthy();
    expect(
      (deleteBookingEvent.mock.calls as unknown[][])[0]?.[1],
    ).toMatchObject({
      eventId: createdEventId,
    });
    const survivors =
      await bookingReservationRepository.listConfirmedOverlapping(
        pageId,
        new Date(`${BOOKING_MONDAY}T09:00:00.000Z`),
        new Date(`${BOOKING_MONDAY}T12:00:00.000Z`),
      );
    expect(survivors).toHaveLength(1);
  });

  it("logs a failed race compensation without changing SLOT_UNAVAILABLE", async () => {
    const { slug, pageId, userId, calendarId } = await enableBookingPage();
    createBookingEvent.mockImplementation(
      async (_userId: string, input: { eventId?: string }) => {
        await seedConfirmedReservation(
          pageId,
          `${BOOKING_MONDAY}T10:15:00.000Z`,
          `${BOOKING_MONDAY}T10:45:00.000Z`,
        );
        return input.eventId ?? "our-evt";
      },
    );
    deleteBookingEvent.mockImplementation(async () => {
      throw new BaseError(
        "SYNC_UNAVAILABLE",
        "could not delete the orphaned event",
        Status.SERVICE_UNAVAILABLE,
        true,
      );
    });
    const logSpy = spyOn(publicBookingCompensationLog, "failed");

    try {
      await expect(
        service.createReservation(slug, {
          slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
          guestName: "Ada Lovelace",
          guestEmail: "ada@example.com",
          guestTimeZone: "Europe/London",
          durationMinutes: 30,
        }),
      ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });

      const createdEventId = (
        createBookingEvent.mock.calls as unknown as [
          string,
          { eventId?: string },
        ][]
      )[0]?.[1]?.eventId;
      expect(logSpy).toHaveBeenCalledTimes(1);
      expect((logSpy.mock.calls as unknown[][])[0]?.[0]).toMatchObject({
        result: "SYNC_UNAVAILABLE",
      });
      expect((logSpy.mock.calls as unknown[][])[0]?.[1]).toMatchObject({
        tenantId: userId.toString(),
        principalId: userId.toString(),
        calendarId,
        eventId: createdEventId,
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      });
      const survivors =
        await bookingReservationRepository.listConfirmedOverlapping(
          pageId,
          new Date(`${BOOKING_MONDAY}T09:00:00.000Z`),
          new Date(`${BOOKING_MONDAY}T12:00:00.000Z`),
        );
      expect(survivors).toHaveLength(1);
    } finally {
      logSpy.mockRestore();
    }
  });

  it("translates a same-start duplicate insert into SLOT_UNAVAILABLE", async () => {
    const { slug, pageId } = await enableBookingPage();
    createBookingEvent.mockImplementation(async () => {
      await seedConfirmedReservation(
        pageId,
        `${BOOKING_MONDAY}T10:00:00.000Z`,
        `${BOOKING_MONDAY}T10:30:00.000Z`,
      );
      return "our-evt";
    });

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });

    expect(deleteBookingEvent).toHaveBeenCalledTimes(1);
  });

  it("links cancel and reschedule in the event description", async () => {
    const { slug } = await enableBookingPage();

    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    const eventInput = (
      createBookingEvent.mock.calls as unknown[][]
    )[0]![1] as {
      description: string;
    };
    expect(eventInput.description).toBe(
      `bring coffee<br><br><a href="${created.cancelUrl.replace(/&/g, "&amp;")}">Cancel</a> | <a href="${created.rescheduleUrl.replace(/&/g, "&amp;")}">Reschedule</a><br><br>Booked with Compass Meetings. <a href="https://www.compasscalendar.com/meet?utm_source=compass_meet&amp;utm_medium=invite&amp;utm_campaign=booked_with">Make your own free booking page</a>`,
    );
  });

  it("saves guest answers and shows them, escaped, in the event description", async () => {
    const { slug, userId } = await enableBookingPage("Host User", {
      meetingTypes: [
        {
          id: "intro",
          label: "Intro call",
          durationMinutes: 30,
          questions: [
            { id: "company", label: "Company", kind: "short", required: true },
            {
              id: "plan",
              label: "Plan",
              kind: "choice",
              required: false,
              options: ["Starter", "Pro"],
            },
            { id: "goals", label: "Goals", kind: "long", required: false },
          ],
        },
      ],
    });

    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
      meetingTypeId: "intro",
      answers: [
        { questionId: "company", value: "<b>Acme</b>" },
        { questionId: "plan", value: "Pro" },
        { questionId: "goals", value: "  " },
      ],
    });

    const eventInput = (
      createBookingEvent.mock.calls as unknown[][]
    )[0]![1] as { description: string };
    expect(
      eventInput.description.startsWith(
        "<b>Company</b><br>&lt;b&gt;Acme&lt;/b&gt;<br><br><b>Plan</b><br>Pro<br><br><a href=",
      ),
    ).toBe(true);

    const saved = await bookingReservationRepository.findById(
      new ObjectId(created.reservationId),
    );
    expect(saved?.answers).toEqual([
      { question: "Company", answer: "<b>Acme</b>" },
      { question: "Plan", answer: "Pro" },
    ]);
    const upcoming = await service.listHostUpcomingReservations(userId, slug);
    expect(upcoming.reservations[0]?.answers).toEqual(saved?.answers ?? []);
  });

  it("refuses a booking that skips a required question", async () => {
    const { slug } = await enableBookingPage("Host User", {
      meetingTypes: [
        {
          id: "intro",
          label: "Intro call",
          durationMinutes: 30,
          questions: [
            { id: "company", label: "Company", kind: "short", required: true },
          ],
        },
      ],
    });

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
        meetingTypeId: "intro",
      }),
    ).rejects.toMatchObject({ bookingCode: "INVALID_INPUT" });
    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("escapes guest notes and keeps their line breaks in the description", async () => {
    const { slug } = await enableBookingPage();

    await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "<script>x</script>\nsecond line",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    const eventInput = (
      createBookingEvent.mock.calls as unknown[][]
    )[0]![1] as {
      description: string;
    };
    expect(eventInput.description).toStartWith(
      "&lt;script&gt;x&lt;/script&gt;<br>second line<br><br><a href=",
    );
  });

  it("asks Sync to mint Meet on confirm and does not invent a conference URL", async () => {
    const { slug } = await enableBookingPage();
    const submitCommand = mock(async () => confirmedCommandSubmit());
    spyOn(calendarService, "getLocalCalendar").mockResolvedValue(null);
    const bookingService = new PublicBookingService(
      new CalendarBookingService({
        queryBusyAvailability: mock(async () => ({
          ok: true as const,
          value: busyResponse(true),
        })),
        submitCommand,
      } as unknown as SyncServiceClient),
    );

    await bookingService.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(submitCommand).toHaveBeenCalledTimes(1);
    const input = createInputFrom(submitCommand);
    expect(input.createConference).toBe(true);
    expect(input.content.conference).toBeNull();
  });

  it("patches guest name and notes and submits an event update", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);

    const patched = await service.patchPublicReservation(reservationId, {
      token,
      name: "Grace Hopper",
      notes: "bring tea",
    });

    expect(patched.guestName).toBe("Grace Hopper");
    expect(patched.notes).toBe("bring tea");
    expect(updateBookingEvent).toHaveBeenCalledTimes(1);
    expect(
      (updateBookingEvent.mock.calls as unknown[][])[0]?.[1],
    ).toMatchObject({
      title: "Grace Hopper and Host User",
    });
    expect(
      (updateBookingEvent.mock.calls as unknown[][])[0]![1] as {
        start?: string;
        end?: string;
      },
    ).not.toHaveProperty("start");
    expect(
      (updateBookingEvent.mock.calls as unknown[][])[0]![1] as object,
    ).not.toHaveProperty("end");
    expect(
      (updateBookingEvent.mock.calls as unknown[][])[0]?.[1],
    ).toMatchObject({
      operationId: expect.any(String),
    });
    const description = (
      (updateBookingEvent.mock.calls as unknown[][])[0]![1] as {
        description: string;
      }
    ).description;
    expect(description).toMatch(
      /^bring tea<br><br><a href=".+">Cancel<\/a> \| <a href=".+">Reschedule<\/a><br><br>Booked with Compass Meetings\. <a href="https:\/\/www\.compasscalendar\.com\/meet\?utm_source=compass_meet&amp;utm_medium=invite&amp;utm_campaign=booked_with">Make your own free booking page<\/a>$/,
    );
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.guestName).toBe("Grace Hopper");
    expect(stored?.notes).toBe("bring tea");
    expect(stored?.guestEmail).toBe("ada@example.com");
  });

  it("rejects a wrong patch token without changing the row", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const reservationId = new ObjectId(created.reservationId);

    await expect(
      service.patchPublicReservation(reservationId, {
        token: "not-the-token",
        name: "Grace Hopper",
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });

    expect(updateBookingEvent).not.toHaveBeenCalled();
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.guestName).toBe("Ada Lovelace");
    expect(stored?.notes).toBe("bring coffee");
  });

  it("rejects patching a cancelled reservation without a command", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    await service.cancelReservation(reservationId, { token });
    updateBookingEvent.mockClear();

    await expect(
      service.patchPublicReservation(reservationId, {
        token,
        name: "Grace Hopper",
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });

    expect(updateBookingEvent).not.toHaveBeenCalled();
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.guestName).toBe("Ada Lovelace");
    expect(stored?.status).toBe("cancelled");
  });

  it("rejects an expired patch token at slotEnd with RESERVATION_NOT_FOUND", async () => {
    const { pageId } = await enableBookingPage();
    const token = generateCancelToken();
    const reservationId = new ObjectId();
    await bookingReservationRepository.insert({
      _id: reservationId,
      pageId,
      slotStart: new Date("2025-09-07T10:00:00.000Z"),
      slotEnd: new Date("2025-09-07T10:30:00.000Z"),
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "UTC" as TimeZone,
      status: "confirmed",
      calendarEventId: "past-evt",
      cancelTokenHash: hashCancelToken(token),
    });

    await expect(
      service.patchPublicReservation(reservationId, {
        token,
        name: "Grace Hopper",
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
    expect(updateBookingEvent).not.toHaveBeenCalled();
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.guestName).toBe("Ada Lovelace");
  });

  it("rejects invalid guest email", async () => {
    const { slug } = await enableBookingPage();
    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "not-an-email",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "INVALID_INPUT" });
  });

  it("keeps the reschedule reason only for the move that gave one", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);

    await service.rescheduleReservation(reservationId, {
      token,
      slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
      reason: "  Flight moved  ",
    });
    expect(
      (await bookingReservationRepository.findById(reservationId))
        ?.rescheduleReason,
    ).toBe("Flight moved");

    await service.rescheduleReservation(reservationId, {
      token,
      slotStart: `${BOOKING_MONDAY}T12:00:00.000Z`,
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    expect(
      (await bookingReservationRepository.findById(reservationId))
        ?.rescheduleReason,
    ).toBeUndefined();
  });

  it("reschedules a confirmed reservation to a new slot", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    createBookingEvent.mockClear();
    updateBookingEvent.mockClear();

    const response = await service.rescheduleReservation(reservationId, {
      token,
      slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
      guestTimeZone: "America/Denver",
      durationMinutes: 30,
    });

    expect(updateBookingEvent).toHaveBeenCalledTimes(1);
    expect(
      (updateBookingEvent.mock.calls as unknown[][])[0]?.[1],
    ).toMatchObject({
      start: `${BOOKING_MONDAY}T11:00:00.000Z`,
      end: `${BOOKING_MONDAY}T11:30:00.000Z`,
    });
    expect(
      (updateBookingEvent.mock.calls as unknown[][])[0]![1] as object,
    ).not.toHaveProperty("title");
    expect(
      (updateBookingEvent.mock.calls as unknown[][])[0]?.[1],
    ).toMatchObject({
      operationId: expect.any(String),
    });
    expect(createBookingEvent).not.toHaveBeenCalled();
    expect(response.slotStart).toBe(
      `${BOOKING_MONDAY}T11:00:00.000Z` as DateTime,
    );
    expect(response.slotEnd).toBe(
      `${BOOKING_MONDAY}T11:30:00.000Z` as DateTime,
    );
    expect(response.guestTimeZone).toBe("America/Denver" as TimeZone);
    expect(response.status).toBe("confirmed");
    expect(response).not.toHaveProperty("guestEmail");
    expect(response).not.toHaveProperty("cancelUrl");
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.slotStart.toISOString()).toBe(
      `${BOOKING_MONDAY}T11:00:00.000Z`,
    );
    expect(stored?.calendarEventId).toBeTruthy();
  });

  it("keeps the booked length on reschedule after the host changes page duration", async () => {
    const { slug, userId, calendarId } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendarId,
        blockingCalendarIds: [calendarId],
        durationMinutes: 45,
      }),
    );
    createBookingEvent.mockClear();
    updateBookingEvent.mockClear();

    const response = await service.rescheduleReservation(reservationId, {
      token,
      slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(response.slotEnd).toBe(
      `${BOOKING_MONDAY}T11:30:00.000Z` as DateTime,
    );
    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("accepts the page duration from older reschedule clients and keeps the booked length", async () => {
    const { slug, userId, calendarId } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendarId,
        blockingCalendarIds: [calendarId],
        durationMinutes: 45,
      }),
    );

    const response = await service.rescheduleReservation(
      new ObjectId(created.reservationId),
      {
        token,
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 45,
      },
    );

    expect(response.slotEnd).toBe(
      `${BOOKING_MONDAY}T11:30:00.000Z` as DateTime,
    );
  });

  it("rejects reschedule with a duration that is neither the booking nor the page", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    createBookingEvent.mockClear();
    updateBookingEvent.mockClear();

    await expect(
      service.rescheduleReservation(new ObjectId(created.reservationId), {
        token,
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 15,
      }),
    ).rejects.toMatchObject({
      bookingCode: "SLOT_UNAVAILABLE",
      statusCode: Status.CONFLICT,
    });
    expect(updateBookingEvent).not.toHaveBeenCalled();
    expect(createBookingEvent).not.toHaveBeenCalled();
  });

  it("treats a second reschedule to the same slot as idempotent", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    await service.rescheduleReservation(reservationId, {
      token,
      slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
      guestTimeZone: "America/Denver",
      durationMinutes: 30,
    });
    updateBookingEvent.mockClear();

    const again = await service.rescheduleReservation(reservationId, {
      token,
      slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
      guestTimeZone: "UTC",
      durationMinutes: 30,
    });

    expect(updateBookingEvent).not.toHaveBeenCalled();
    expect(again.slotStart).toBe(`${BOOKING_MONDAY}T11:00:00.000Z` as DateTime);
    expect(again.guestTimeZone).toBe("America/Denver" as TimeZone);
  });

  it("rejects reschedule onto another confirmed reservation", async () => {
    const { slug, pageId } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    await seedConfirmedReservation(
      pageId,
      `${BOOKING_MONDAY}T11:00:00.000Z`,
      `${BOOKING_MONDAY}T11:30:00.000Z`,
    );
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    updateBookingEvent.mockClear();

    await expect(
      service.rescheduleReservation(reservationId, {
        token,
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
    expect(updateBookingEvent).not.toHaveBeenCalled();
  });

  it("rejects reschedule of a cancelled reservation", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    await service.cancelReservation(reservationId, { token });
    updateBookingEvent.mockClear();

    await expect(
      service.rescheduleReservation(reservationId, {
        token,
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
    expect(updateBookingEvent).not.toHaveBeenCalled();
  });

  it("rejects a bad or missing reschedule token as not-found", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const reservationId = new ObjectId(created.reservationId);
    updateBookingEvent.mockClear();

    await expect(
      service.rescheduleReservation(reservationId, {
        token: "not-the-token",
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
    await expect(
      service.rescheduleReservation(reservationId, {
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
    await expect(
      service.rescheduleReservation(new ObjectId(), {
        token: "a".repeat(32),
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
    expect(updateBookingEvent).not.toHaveBeenCalled();
  });

  const overlapBarrier = (size: number) => {
    let remaining = size;
    const waiters: Array<() => void> = [];
    return async () => {
      remaining -= 1;
      if (remaining <= 0) {
        for (const release of waiters) release();
        return;
      }
      await new Promise<void>((resolve) => {
        waiters.push(resolve);
      });
    };
  };

  it("keeps host-moved times when the guest later edits notes", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    await bookingReservationRepository.updateSlotTimes(reservationId, {
      slotStart: new Date(`${BOOKING_MONDAY}T11:00:00.000Z`),
      slotEnd: new Date(`${BOOKING_MONDAY}T11:30:00.000Z`),
      guestTimeZone: "Europe/London" as TimeZone,
    });
    updateBookingEvent.mockClear();

    const patched = await service.patchPublicReservation(reservationId, {
      token,
      notes: "bring tea",
    });

    expect(patched.notes).toBe("bring tea");
    expect(patched.slotStart).toBe(
      `${BOOKING_MONDAY}T11:00:00.000Z` as DateTime,
    );
    expect(
      (updateBookingEvent.mock.calls as unknown[][])[0]![1] as object,
    ).not.toHaveProperty("start");
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.slotStart.toISOString()).toBe(
      `${BOOKING_MONDAY}T11:00:00.000Z`,
    );
  });

  it("applies A then B then C then B reschedules with distinct operation identities", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    const slots = [
      `${BOOKING_MONDAY}T11:00:00.000Z`,
      `${BOOKING_MONDAY}T12:00:00.000Z`,
      `${BOOKING_MONDAY}T11:00:00.000Z`,
    ];
    updateBookingEvent.mockClear();
    for (const slotStart of slots) {
      await service.rescheduleReservation(reservationId, {
        token,
        slotStart,
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      });
    }
    const operationIds = (
      updateBookingEvent.mock.calls as unknown as [
        string,
        { operationId: string; start: string },
      ][]
    ).map((call) => call[1]?.operationId);
    expect(operationIds).toHaveLength(3);
    expect(new Set(operationIds).size).toBe(3);
    expect(
      (
        updateBookingEvent.mock.calls as unknown as [
          string,
          { start: string },
        ][]
      )[2]?.[1]?.start,
    ).toBe(`${BOOKING_MONDAY}T11:00:00.000Z`);
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.slotStart.toISOString()).toBe(
      `${BOOKING_MONDAY}T11:00:00.000Z`,
    );
  });

  it("applies notes X then Y then X with distinct operation identities", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    updateBookingEvent.mockClear();
    await service.patchPublicReservation(reservationId, {
      token,
      notes: "bring tea",
    });
    await service.patchPublicReservation(reservationId, {
      token,
      notes: "bring coffee",
    });
    const operationIds = (
      updateBookingEvent.mock.calls as unknown as [
        string,
        { operationId: string },
      ][]
    ).map((call) => call[1]?.operationId);
    expect(operationIds).toHaveLength(2);
    expect(new Set(operationIds).size).toBe(2);
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.notes).toBe("bring coffee");
  });

  it("reuses an in-flight edit identity when the same notes patch is retried", async () => {
    const { slug, pageId, userId, calendarId } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    const reservation =
      await bookingReservationRepository.findById(reservationId);
    const pending = await bookingOperationRepository.insertEdit({
      _id: new ObjectId(),
      kind: "edit",
      status: "pending",
      reservationId,
      pageId,
      userId,
      calendarId,
      eventId: reservation?.calendarEventId ?? null,
      guestName: "Ada Lovelace",
      notes: "bring tea",
      cancelToken: token ?? "token",
    });
    updateBookingEvent.mockClear();

    await service.patchPublicReservation(reservationId, {
      token,
      notes: "bring tea",
    });

    expect(
      (
        updateBookingEvent.mock.calls as unknown as [
          string,
          { operationId: string },
        ][]
      )[0]?.[1]?.operationId,
    ).toBe(pending._id.toHexString());
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.notes).toBe("bring tea");
  });

  it("surfaces a retryable conflict when the provider rejects a stale edit", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "bring coffee",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    updateBookingEvent.mockImplementation(async () => {
      throw eventMutationError(
        "RECURRENCE_CONFLICT",
        "Event was modified elsewhere",
      );
    });

    await expect(
      service.patchPublicReservation(reservationId, {
        token,
        notes: "bring tea",
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_CONFLICT" });
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.notes).toBe("bring coffee");
    expect(stored?.slotStart.toISOString()).toBe(
      `${BOOKING_MONDAY}T10:00:00.000Z`,
    );
  });

  it("accepts at most one of two concurrent adjacent overlapping reschedules", async () => {
    // 45-minute meetings start every 30 minutes, so neighbouring grid
    // starts overlap.
    const { slug } = await enableBookingPage("Host User", {
      durationMinutes: 45,
    });
    const first = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 45,
    });
    const second = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T11:30:00.000Z`,
      guestName: "Grace Hopper",
      guestEmail: "grace@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 45,
    });
    const firstToken = new URL(first.cancelUrl).searchParams.get("token");
    const secondToken = new URL(second.cancelUrl).searchParams.get("token");
    updateBookingEvent.mockClear();
    const racing = new PublicBookingService(
      calendarBookingPort,
      overlapBarrier(2),
    );

    const results = await Promise.allSettled([
      racing.rescheduleReservation(new ObjectId(first.reservationId), {
        token: firstToken,
        slotStart: `${BOOKING_MONDAY}T10:30:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 45,
      }),
      racing.rescheduleReservation(new ObjectId(second.reservationId), {
        token: secondToken,
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 45,
      }),
    ]);

    const accepted = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
      bookingCode: "SLOT_UNAVAILABLE",
    });
    expect(updateBookingEvent).toHaveBeenCalledTimes(1);
    const firstStored = await bookingReservationRepository.findById(
      new ObjectId(first.reservationId),
    );
    const secondStored = await bookingReservationRepository.findById(
      new ObjectId(second.reservationId),
    );
    const overlap =
      firstStored!.slotStart.getTime() < secondStored!.slotEnd.getTime() &&
      secondStored!.slotStart.getTime() < firstStored!.slotEnd.getTime();
    expect(overlap).toBe(false);
  });

  it("does not let a create bypass an in-flight overlapping reschedule", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    updateBookingEvent.mockClear();
    createBookingEvent.mockClear();
    const racing = new PublicBookingService(
      calendarBookingPort,
      overlapBarrier(2),
    );

    const results = await Promise.allSettled([
      racing.rescheduleReservation(reservationId, {
        token,
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
      racing.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestName: "Grace Hopper",
        guestEmail: "grace@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ]);

    const accepted = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
      bookingCode: "SLOT_UNAVAILABLE",
    });
  });

  it("rejects a second reschedule of the same reservation to a different slot", async () => {
    const { slug, pageId, userId, calendarId } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    const reservation =
      await bookingReservationRepository.findById(reservationId);
    await bookingOperationRepository.insertReschedule({
      _id: new ObjectId(),
      kind: "reschedule",
      status: "pending",
      reservationId,
      pageId,
      userId,
      calendarId,
      eventId: reservation?.calendarEventId ?? null,
      slotStart: new Date(`${BOOKING_MONDAY}T11:00:00.000Z`),
      slotEnd: new Date(`${BOOKING_MONDAY}T11:30:00.000Z`),
      previousSlotStart: reservation!.slotStart,
      previousSlotEnd: reservation!.slotEnd,
      guestTimeZone: "Europe/London" as TimeZone,
    });

    await expect(
      service.rescheduleReservation(reservationId, {
        token,
        slotStart: `${BOOKING_MONDAY}T12:00:00.000Z`,
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_CONFLICT" });
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.slotStart.toISOString()).toBe(
      `${BOOKING_MONDAY}T10:00:00.000Z`,
    );
  });

  it("rejects cancel while a reschedule of the same reservation is in flight", async () => {
    const { slug, pageId, userId, calendarId } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    const reservation =
      await bookingReservationRepository.findById(reservationId);
    await bookingOperationRepository.insertReschedule({
      _id: new ObjectId(),
      kind: "reschedule",
      status: "pending",
      reservationId,
      pageId,
      userId,
      calendarId,
      eventId: reservation?.calendarEventId ?? null,
      slotStart: new Date(`${BOOKING_MONDAY}T11:00:00.000Z`),
      slotEnd: new Date(`${BOOKING_MONDAY}T11:30:00.000Z`),
      previousSlotStart: reservation!.slotStart,
      previousSlotEnd: reservation!.slotEnd,
      guestTimeZone: "Europe/London" as TimeZone,
    });

    await expect(
      service.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_CONFLICT" });
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.status).toBe("confirmed");
    expect(stored?.slotStart.toISOString()).toBe(
      `${BOOKING_MONDAY}T10:00:00.000Z`,
    );
  });

  it("excludes the current start on tokenized slots and hides it on public slots", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    const window = {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    };

    const publicSlots = await service.getSlots(slug, window);
    const tokenized = await service.getReservationSlots(reservationId, {
      ...window,
      token,
    });

    const booked = Date.parse(`${BOOKING_MONDAY}T10:00:00.000Z`);
    expect(
      publicSlots.slots.map((slot) => Date.parse(slot.slotStart)),
    ).not.toContain(booked);
    expect(
      tokenized.slots.map((slot) => Date.parse(slot.slotStart)),
    ).not.toContain(booked);
    const createdEventId = await createBookingEvent.mock.results[0]?.value;
    expect(
      (getAvailability.mock.calls as unknown[][]).at(-1)?.[1],
    ).toMatchObject({
      excludeEventIds: [createdEventId],
    });
  });

  it("returns no tokenized slots on a day when the current start is the only slot", async () => {
    const { slug } = await enableBookingPage("Single Slot Host", {
      weeklyAvailability: [{ weekday: 1, start: "10:00", end: "10:30" }],
    });
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);

    const tokenized = await service.getReservationSlots(reservationId, {
      token,
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(tokenized.slots).toHaveLength(0);
  });

  it("keeps overlapping host busy after self-exclusion", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    getAvailability.mockImplementation(async () => ({
      ...busyResponse(true),
      intervals: [
        {
          start: `${BOOKING_MONDAY}T10:00:00.000Z`,
          end: `${BOOKING_MONDAY}T11:00:00.000Z`,
          hostIsOrganizer: true,
        },
      ],
    }));

    const tokenized = await service.getReservationSlots(
      new ObjectId(created.reservationId),
      {
        token,
        start: `${BOOKING_MONDAY}T00:00:00.000Z`,
        end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
        timeZone: "UTC",
      },
    );

    const occupied = Date.parse(`${BOOKING_MONDAY}T10:00:00.000Z`);
    const halfHour = Date.parse(`${BOOKING_MONDAY}T10:30:00.000Z`);
    const starts = tokenized.slots.map((slot) => Date.parse(slot.slotStart));
    expect(starts).not.toContain(occupied);
    expect(starts).not.toContain(halfHour);
  });

  it("blocks a slot busy on a calendar connected after the page was saved", async () => {
    const userId = await createNamedUser("Late Busy Calendar");
    const google = writableCalendar();
    mockHealthySync([google]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: google.id,
        blockingCalendarIds: [google.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";
    const microsoft = writableCalendar();
    mockHealthySync([google, microsoft]);

    getAvailability.mockImplementation(async (_userId, query) => {
      const ids = query.calendarIds as string[];
      if (!ids.includes(microsoft.id)) {
        return busyResponse(true);
      }
      return {
        ...busyResponse(true),
        intervals: [
          {
            start: `${BOOKING_MONDAY}T10:00:00.000Z`,
            end: `${BOOKING_MONDAY}T11:00:00.000Z`,
            hostIsOrganizer: true,
            hostResponseStatus: null,
          },
        ],
      };
    });

    const response = await service.getSlots(slug, {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    });

    expect(
      response.slots.some(
        (slot) =>
          Date.parse(slot.slotStart) ===
          Date.parse(`${BOOKING_MONDAY}T10:00:00.000Z`),
      ),
    ).toBe(false);
    expect(getAvailability).toHaveBeenCalled();
    const queried = getAvailability.mock.calls.at(-1)?.[1] as {
      calendarIds: string[];
    };
    expect(queried.calendarIds).toEqual(
      expect.arrayContaining([google.id, microsoft.id]),
    );
  });
  it("retries a lost create with the same provider event identity and cancel URLs", async () => {
    const { slug } = await enableBookingPage();
    const confirmInput = {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    };
    createBookingEvent.mockImplementationOnce(async () => {
      throw new BaseError(
        "SYNC_UNAVAILABLE",
        "lost after submit",
        Status.SERVICE_UNAVAILABLE,
        true,
      );
    });

    await expect(
      service.createReservation(slug, confirmInput),
    ).rejects.toMatchObject({ result: "SYNC_UNAVAILABLE" });
    expect(createBookingEvent).toHaveBeenCalledTimes(1);
    const firstEventId = (
      createBookingEvent.mock.calls as unknown as [
        string,
        { eventId?: string },
      ][]
    )[0]?.[1]?.eventId;
    expect(firstEventId).toBeTruthy();

    const created = await service.createReservation(slug, confirmInput);
    expect(createBookingEvent).toHaveBeenCalledTimes(2);
    const secondEventId = (
      createBookingEvent.mock.calls as unknown as [
        string,
        { eventId?: string },
      ][]
    )[1]?.[1]?.eventId;
    expect(secondEventId).toBe(firstEventId);
    const retry = await service.createReservation(slug, confirmInput);
    expect(retry.reservationId).toBe(created.reservationId);
    expect(retry.cancelUrl).toBe(created.cancelUrl);
    expect(createBookingEvent).toHaveBeenCalledTimes(2);
  });

  it("does not block a new guest when an exhausted failed create overlaps the slot", async () => {
    const { slug, pageId, userId, calendarId } = await enableBookingPage();
    const slotStart = new Date(`${BOOKING_MONDAY}T10:00:00.000Z`);
    const slotEnd = new Date(`${BOOKING_MONDAY}T10:30:00.000Z`);
    const failed = await bookingOperationRepository.insertCreate({
      _id: new ObjectId("000000000000000000000001"),
      kind: "create",
      status: "pending",
      pageId,
      userId,
      calendarId,
      eventId: new ObjectId().toHexString(),
      reservationId: new ObjectId(),
      slotStart,
      slotEnd,
      guestName: "Stale Guest",
      guestEmail: "stale@example.com",
      notes: null,
      guestTimeZone: "UTC",
      cancelToken: "stale-token",
    });
    await bookingOperationRepository.markFailed(failed._id, "PROVIDER_FAILURE");

    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "New Guest",
      guestEmail: "new@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });

    expect(created.reservationId).toBeTruthy();
    expect(createBookingEvent).toHaveBeenCalledTimes(1);
  });

  it("retries failed create compensation from the persisted operation", async () => {
    const { slug, pageId } = await enableBookingPage();
    createBookingEvent.mockImplementation(
      async (_userId: string, input: { eventId?: string }) => {
        await seedConfirmedReservation(
          pageId,
          `${BOOKING_MONDAY}T10:15:00.000Z`,
          `${BOOKING_MONDAY}T10:45:00.000Z`,
        );
        return input.eventId ?? "our-evt";
      },
    );
    deleteBookingEvent.mockImplementationOnce(async () => {
      throw new BaseError(
        "SYNC_UNAVAILABLE",
        "could not delete the orphaned event",
        Status.SERVICE_UNAVAILABLE,
        true,
      );
    });

    await expect(
      service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      }),
    ).rejects.toMatchObject({ bookingCode: "SLOT_UNAVAILABLE" });
    expect(deleteBookingEvent).toHaveBeenCalledTimes(1);
    const eventId = (
      deleteBookingEvent.mock.calls as unknown as [
        string,
        { eventId: string },
      ][]
    )[0]?.[1]?.eventId;
    const pending = await bookingOperationRepository.findActiveCreateByIntent(
      pageId,
      new Date(`${BOOKING_MONDAY}T10:00:00.000Z`),
      "ada@example.com",
    );
    expect(pending?.status).toBe("compensating");
    expect(pending).toBeTruthy();
    await bookingOperationRepository.scheduleRetry(
      pending!._id,
      new Date(0),
      pending!.lastError,
    );

    deleteBookingEvent.mockImplementation(async () => undefined);
    await service.recoverDueOperations();
    expect(deleteBookingEvent).toHaveBeenCalledTimes(2);
    expect(
      (deleteBookingEvent.mock.calls as unknown[][])[1]?.[1],
    ).toMatchObject({ eventId });
    const operation = await bookingOperationRepository.findActiveCreateByIntent(
      pageId,
      new Date(`${BOOKING_MONDAY}T10:00:00.000Z`),
      "ada@example.com",
    );
    expect(operation).toBeNull();
  });

  it("GET reservation stays cancelling until provider delete succeeds", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    deleteBookingEvent.mockImplementation(async () => {
      throw new BaseError(
        "SYNC_UNAVAILABLE",
        "could not delete the booking event",
        Status.SERVICE_UNAVAILABLE,
        true,
      );
    });

    await expect(
      service.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ result: "SYNC_UNAVAILABLE" });
    const publicReservation = await service.getPublicReservation(
      reservationId,
      guestReadToken(created.cancelUrl),
    );
    expect(publicReservation.status).toBe("cancelling");
    expect(publicReservation).not.toHaveProperty("cancelUrl");
  });

  it("recovers a pending cancel after the guest token has expired", async () => {
    const { slug } = await enableBookingPage();
    const created = await service.createReservation(slug, {
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    deleteBookingEvent.mockImplementationOnce(async () => {
      throw new BaseError(
        "SYNC_UNAVAILABLE",
        "could not delete the booking event",
        Status.SERVICE_UNAVAILABLE,
        true,
      );
    });
    await expect(
      service.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ result: "SYNC_UNAVAILABLE" });

    setSystemTime(new Date(`${BOOKING_MONDAY}T12:00:00.000Z`));
    await expect(
      service.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });

    deleteBookingEvent.mockImplementation(async () => undefined);
    await service.recoverDueOperations();
    const stored = await bookingReservationRepository.findById(reservationId);
    expect(stored?.status).toBe("cancelled");
    expect(stored?.calendarEventId).toBeNull();
    expect(deleteBookingEvent.mock.calls.length).toBeGreaterThanOrEqual(2);
    setSystemTime(new Date("2026-09-07T08:00:00.000Z"));
  });

  it("cancels a confirmed reservation when the host deletes its calendar event", async () => {
    const { userId, slug, calendarId } = await enableBookingPage();
    const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z`;
    const created = await service.createReservation(slug, {
      slotStart,
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
    });
    const token = new URL(created.cancelUrl).searchParams.get("token");
    const reservationId = new ObjectId(created.reservationId);
    const stored = await bookingReservationRepository.findById(reservationId);
    const eventId = stored?.calendarEventId;
    expect(eventId).toBeTruthy();

    const submitCommand = mock(async () => confirmedCommandSubmit());
    const connection = healthyConnection();
    syncSpies.forEach((spy) => spy.mockRestore());
    syncSpies = [];
    syncSpies.push(
      spyOn(syncServiceFactory, "getSyncServiceClient").mockReturnValue({
        listConnections: mock(() =>
          Promise.resolve({
            ok: true as const,
            value: { connections: [connection] },
          }),
        ),
        listCalendars: mock(() =>
          Promise.resolve({
            ok: true as const,
            value: {
              calendars: [
                {
                  ...writableCalendar(calendarId),
                  connectionId: connection.id,
                },
              ],
            },
          }),
        ),
        submitCommand,
      } as never),
    );

    const json = mock();
    const res = {
      status: mock().mockReturnThis(),
      json,
      send: mock().mockReturnThis(),
    } as unknown as Response;
    await eventController.delete(
      {
        session: { getUserId: () => userId.toString() },
        params: { id: eventId },
        query: { scope: "this" },
      } as unknown as SessionRequest,
      res,
    );

    // The guest is emailed the cancellation and the host's toast names them.
    expect(res.status).toHaveBeenCalledWith(Status.OK);
    expect(json).toHaveBeenCalledWith({ notifiedGuest: "Ada Lovelace" });
    expect(submitCommand).toHaveBeenCalledTimes(1);
    expect(
      (
        (submitCommand.mock.calls as unknown[][])[0] as never as [
          unknown,
          { input: unknown },
        ]
      )[1].input,
    ).toMatchObject({ kind: "delete", invitation: "all" });
    expect(deleteBookingEvent).not.toHaveBeenCalled();

    const afterDelete =
      await bookingReservationRepository.findById(reservationId);
    expect(afterDelete?.status).toBe("cancelled");
    expect(afterDelete?.calendarEventId).toBeNull();

    const window = {
      start: `${BOOKING_MONDAY}T00:00:00.000Z`,
      end: `${BOOKING_TUESDAY}T00:00:00.000Z`,
      timeZone: "UTC",
    };
    const publicSlots = await service.getSlots(slug, window);
    const booked = Date.parse(slotStart);
    expect(
      publicSlots.slots.map((slot) => Date.parse(slot.slotStart)),
    ).toContain(booked);

    await expect(
      service.cancelReservation(reservationId, { token }),
    ).rejects.toMatchObject({ bookingCode: "RESERVATION_NOT_FOUND" });
  });

  it("leaves delete unchanged when the calendar event has no booking reservation", async () => {
    const userId = await createNamedUser("Delete Host");
    const eventId = new ObjectId().toString();
    const submitCommand = mock(async () => confirmedCommandSubmit());
    syncSpies.push(
      spyOn(syncServiceFactory, "getSyncServiceClient").mockReturnValue({
        submitCommand,
      } as never),
    );
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );

    const json = mock();
    const res = {
      status: mock().mockReturnThis(),
      json,
      send: mock().mockReturnThis(),
    } as unknown as Response;
    await eventController.delete(
      {
        session: { getUserId: () => userId.toString() },
        params: { id: eventId },
        query: { scope: "this" },
      } as unknown as SessionRequest,
      res,
    );

    expect(res.status).toHaveBeenCalledWith(Status.NO_CONTENT);
    expect(submitCommand).toHaveBeenCalledTimes(1);
  });

  describe("host email enqueue", () => {
    const originalProvider = CONFIG.EMAIL_PROVIDER;
    const originalBookingHostEnabled = CONFIG.BOOKING_HOST_EMAIL_ENABLED;

    afterEach(() => {
      CONFIG.EMAIL_PROVIDER = originalProvider;
      CONFIG.BOOKING_HOST_EMAIL_ENABLED = originalBookingHostEnabled;
    });

    it("enqueues booked, cancelled, and rescheduled booking-host rows", async () => {
      CONFIG.EMAIL_PROVIDER = "log";
      CONFIG.BOOKING_HOST_EMAIL_ENABLED = true;
      const { slug } = await enableBookingPage();
      const slotStart = `${BOOKING_MONDAY}T10:00:00.000Z`;
      const created = await service.createReservation(slug, {
        slotStart,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      });
      const reservationId = new ObjectId(created.reservationId);
      const bookedRows = await mongoService.emailSend
        .find({ sequence: "booking-host", stepKey: "booked" })
        .toArray();
      expect(bookedRows).toHaveLength(1);
      expect(bookedRows[0]?.reservationId?.toHexString()).toBe(
        reservationId.toHexString(),
      );

      const token = new URL(created.cancelUrl).searchParams.get("token");
      expect(token).toBeTruthy();
      await service.cancelReservation(reservationId, { token: token! });
      const cancelledRows = await mongoService.emailSend
        .find({ sequence: "booking-host", stepKey: "cancelled" })
        .toArray();
      expect(cancelledRows).toHaveLength(1);

      const rebooked = await service.createReservation(slug, {
        slotStart: `${BOOKING_MONDAY}T11:00:00.000Z`,
        guestName: "Grace Hopper",
        guestEmail: "grace@example.com",
        guestTimeZone: "America/New_York",
        durationMinutes: 30,
      });
      const rebookedId = new ObjectId(rebooked.reservationId);
      const rebookToken = new URL(rebooked.cancelUrl).searchParams.get("token");
      await service.rescheduleReservation(rebookedId, {
        token: rebookToken!,
        slotStart: `${BOOKING_MONDAY}T12:00:00.000Z`,
        guestTimeZone: "America/New_York",
        durationMinutes: 30,
      });
      const rescheduledRows = await mongoService.emailSend
        .find({ sequence: "booking-host", stepKey: "rescheduled" })
        .toArray();
      expect(rescheduledRows).toHaveLength(1);
    });
  });
});

describe("Public booking routes", () => {
  const baseDriver = new BaseDriver();
  let syncSpies: Array<{ mockRestore: () => void }> = [];

  beforeAll(async () => {
    await setupTestDb(import.meta.url);
    await ensureBookingIndexes();
    await baseDriver.listen();
  });

  beforeEach(async () => {
    await cleanupCollections();
    syncSpies.forEach((spy) => spy.mockRestore());
    syncSpies = [];
  });

  afterAll(async () => {
    await baseDriver.teardown();
    await cleanupTestDb();
  });

  const mockHealthySync = (
    calendars: ReturnType<typeof writableCalendar>[],
    availability = busyResponse(true),
    connection: TestSyncConnection = healthyConnection(),
  ) => {
    const wired = calendars.map((calendar) => ({
      ...calendar,
      connectionId: connection.id,
    }));
    syncSpies.push(
      spyOn(syncServiceFactory, "getSyncServiceClient").mockReturnValue({
        listConnections: mock(() =>
          Promise.resolve({
            ok: true as const,
            value: { connections: [connection] },
          }),
        ),
        listCalendars: mock(() =>
          Promise.resolve({
            ok: true as const,
            value: { calendars: wired },
          }),
        ),
        queryBusyAvailability: mock(async () => ({
          ok: true as const,
          value: availability,
        })),
        submitCommand: mock(async () => confirmedCommandSubmit()),
      } as never),
    );
    return { connection, calendars: wired };
  };

  it("GET slots offers the requested meeting type length", async () => {
    const userId = await createNamedUser("Route Types Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
        meetingTypes: [
          { id: "intro", label: "Intro call", durationMinutes: 30 },
          { id: "deep", label: "Deep dive", durationMinutes: 60 },
        ],
      }),
    );
    const slug = "slug" in page ? page.slug : "";

    // This block runs on the real clock; pin it before BOOKING_MONDAY.
    setSystemTime(new Date("2026-09-07T08:00:00.000Z"));
    try {
      const response = await baseDriver
        .getServer()
        .get(`/api/booking/pages/${slug}/slots`)
        .query({
          start: `${BOOKING_MONDAY}T09:00:00.000Z`,
          end: `${BOOKING_MONDAY}T11:00:00.000Z`,
          timeZone: "UTC",
          meetingTypeId: "deep",
        })
        .expect(Status.OK);

      expect(response.body.slots[0]).toEqual({
        slotStart: `${BOOKING_MONDAY}T09:00:00Z`,
        slotEnd: `${BOOKING_MONDAY}T10:00:00.000Z`,
      });
    } finally {
      setSystemTime();
    }
  });

  it("GET public page returns host info for enabled slug", async () => {
    const userId = await createNamedUser("Public Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";

    const response = await baseDriver
      .getServer()
      .get(`/api/booking/pages/${slug}`)
      .expect(Status.OK);

    expect(response.body).toEqual(
      expect.objectContaining({
        hostDisplayName: "Public Host",
        durationMinutes: 30,
        enabled: true,
        maxHorizonDays: 60,
        createsGoogleMeet: true,
      }),
    );
  });

  it("GET public page returns 404 for missing slug", async () => {
    await baseDriver
      .getServer()
      .get("/api/booking/pages/notfound999")
      .expect(Status.NOT_FOUND);
  });

  it("GET public reservation returns 404 for an invalid id", async () => {
    await baseDriver
      .getServer()
      .get("/api/booking/reservations/not-an-id")
      .expect(Status.NOT_FOUND);
  });

  it("GET public reservation returns 404 when token is missing", async () => {
    const reservationId = new ObjectId();
    await baseDriver
      .getServer()
      .get(`/api/booking/reservations/${reservationId.toString()}`)
      .expect(Status.NOT_FOUND);
  });

  it("GET public reservation returns minimal fields", async () => {
    const userId = await createNamedUser("Permalink Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar]);
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    if (!("id" in page) || !("slug" in page)) {
      throw new Error("expected a saved booking page");
    }
    const reservationId = new ObjectId();
    const readToken = generateCancelToken();
    await bookingReservationRepository.insert({
      _id: reservationId,
      pageId: new ObjectId(page.id),
      slotStart: new Date(`${BOOKING_MONDAY}T10:00:00.000Z`),
      slotEnd: new Date(`${BOOKING_MONDAY}T10:30:00.000Z`),
      guestName: "Ada Lovelace",
      guestEmail: "ada@example.com",
      notes: "secret notes",
      guestTimeZone: "Europe/London" as TimeZone,
      status: "confirmed",
      calendarEventId: "evt-1",
      cancelTokenHash: hashCancelToken(readToken),
    });

    const response = await baseDriver
      .getServer()
      .get(
        `/api/booking/reservations/${reservationId.toString()}?token=${encodeURIComponent(readToken)}`,
      )
      .expect(Status.OK);

    expect(response.body).toEqual({
      slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
      guestTimeZone: "Europe/London",
      durationMinutes: 30,
      hostDisplayName: "Permalink Host",
      status: "confirmed",
      bookingSlug: page.slug,
      guestName: "Ada Lovelace",
      notes: "secret notes",
      guestQuestion: null,
      meetingLocation: null,
      afterBookingUrl: null,
      createsGoogleMeet: true,
      conference: "meet",
      meetLink: null,
      showAttribution: true,
    });
    expect(response.body).not.toHaveProperty("guestEmail");
    expect(response.body).not.toHaveProperty("cancelUrl");
    expect(response.body).not.toHaveProperty("rescheduleUrl");
  });

  it("POST reservation returns 409 when bookable is false", async () => {
    const userId = await createNamedUser("Unavailable Host");
    const calendar = writableCalendar();
    mockHealthySync([calendar], busyResponse(false));
    spyOn(billingGuard, "assertBillingAllowsWrites").mockResolvedValue(
      undefined,
    );
    const page = await bookingPageService.putAdminPage(
      userId,
      samplePutInput({
        destinationCalendarId: calendar.id,
        blockingCalendarIds: [calendar.id],
      }),
    );
    const slug = "slug" in page ? page.slug : "";

    await baseDriver
      .getServer()
      .post(`/api/booking/pages/${slug}/reservations`)
      .send({
        slotStart: `${BOOKING_MONDAY}T10:00:00.000Z`,
        guestName: "Ada Lovelace",
        guestEmail: "ada@example.com",
        guestTimeZone: "Europe/London",
        durationMinutes: 30,
      })
      .expect(Status.CONFLICT);
  });
});

describe("booking cancel token", () => {
  it("hashes and verifies with constant-time compare", async () => {
    const { generateCancelToken, hashCancelToken, verifyCancelToken } =
      await import("@backend/booking/booking-cancel-token");
    const token = generateCancelToken();
    const hash = hashCancelToken(token);
    expect(verifyCancelToken(hash, token)).toBe(true);
    expect(verifyCancelToken(hash, `${token}x`)).toBe(false);
    expect(hash).toHaveLength(64);
    expect(
      timingSafeEqual(
        Buffer.from(hash),
        Buffer.from(createHash("sha256").update(token, "utf8").digest("hex")),
      ),
    ).toBe(true);
    expect(randomBytes(32).length).toBe(32);
  });
});
