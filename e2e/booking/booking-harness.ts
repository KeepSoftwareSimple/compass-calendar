import { expect, type Locator, type Page } from "@playwright/test";
import { DEFAULT_WEEKLY_AVAILABILITY } from "@core/types/booking.contracts";
import { E2E_APP_CONFIG_VERSION } from "../utils/test-constants";

/** Guest `/meet` pages are served by apps/booking-web (see playwright.config.ts). */
export function publicBookingAppUrl(path: string): string {
  const port = process.env.BOOKING_WEB_PORT ?? "9151";
  return `http://localhost:${port}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Mirrors production: public reservation GET requires `?token=`. */
function publicReservationReadDenied(url: URL): boolean {
  const token = url.searchParams.get("token");
  return token == null || token.trim() === "";
}

/** ObjectId-shaped id for stubbed Google calendar in host settings e2e. */
export const BOOKING_CALENDAR_ID = "64b7f0a1c2d3e4f5a6b7c8d9";

/** ObjectId-shaped id for the stubbed Compass-local calendar. */
export const COMPASS_CALENDAR_ID = "64b7f0a1c2d3e4f5a6b7c8e0";

/** ObjectId-shaped id for a stubbed Apple iCloud calendar. */
export const APPLE_BOOKING_CALENDAR_ID = "64b7f0a1c2d3e4f5a6b7c8e1";

/** ObjectId-shaped id for a stubbed Microsoft Outlook calendar. */
export const MICROSOFT_BOOKING_CALENDAR_ID = "64b7f0a1c2d3e4f5a6b7c8e2";

export const HOST_ACCOUNT_EMAIL = "host@example.com";
export const APPLE_ACCOUNT_EMAIL = "host@icloud.com";
export const MICROSOFT_ACCOUNT_EMAIL = "host@outlook.com";

/** Stub SyncConnectionSummary for a Microsoft account. */
export const microsoftConnectionSummary = (overrides?: {
  stateReason?: string | null;
  connectionState?:
    | "NOT_CONNECTED"
    | "RECONNECT_REQUIRED"
    | "IMPORTING"
    | "HEALTHY"
    | "ATTENTION";
}) => ({
  id: "e2e-microsoft-connection",
  provider: "microsoft" as const,
  state: "healthy",
  stateReason: overrides?.stateReason ?? null,
  lastSyncedAt: null,
  lastHealthyAt: null,
  accountEmail: MICROSOFT_ACCOUNT_EMAIL,
  connectionState: overrides?.connectionState ?? ("HEALTHY" as const),
  canSuggestContacts: false,
});

/** Stub calendar list entry for an Apple booking destination. */
export const appleBookingCalendar = {
  id: APPLE_BOOKING_CALENDAR_ID,
  name: "Personal",
  description: "",
  timeZone: "America/Chicago",
  foregroundColor: "#ffffff",
  backgroundColor: "#8E8E93",
  provider: "apple" as const,
  access: "owner" as const,
  capabilities: {
    canReadAvailability: true,
    canReadDetails: true,
    canWrite: true,
    canManage: true,
    canWatchEvents: true,
    canInviteAttendees: true,
    conferenceKinds: [],
  },
  isPrimary: true,
  isVisible: true,
  isActive: true,
  createsGoogleMeet: false,
  conference: "none" as const,
  accountEmail: APPLE_ACCOUNT_EMAIL,
};

/** Stub calendar list entry for a Microsoft booking destination with Teams. */
export const microsoftBookingCalendar = {
  id: MICROSOFT_BOOKING_CALENDAR_ID,
  name: "Work",
  description: "",
  timeZone: "America/Chicago",
  foregroundColor: "#ffffff",
  backgroundColor: "#0078D4",
  provider: "microsoft" as const,
  access: "owner" as const,
  capabilities: {
    canReadAvailability: true,
    canReadDetails: true,
    canWrite: true,
    canManage: true,
    canWatchEvents: true,
    canInviteAttendees: true,
    conferenceKinds: ["teams"] as const,
  },
  isPrimary: true,
  isVisible: true,
  isActive: true,
  createsGoogleMeet: false,
  conference: "teams" as const,
  accountEmail: MICROSOFT_ACCOUNT_EMAIL,
};

function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  };
}

const googleCalendar = {
  id: BOOKING_CALENDAR_ID,
  name: "Work",
  description: "",
  timeZone: "America/Chicago",
  foregroundColor: "#ffffff",
  backgroundColor: "#4285f4",
  provider: "google",
  access: "owner",
  capabilities: {
    canReadAvailability: true,
    canReadDetails: true,
    canWrite: true,
    canManage: true,
    canWatchEvents: true,
    canInviteAttendees: true,
    conferenceKinds: ["meet"],
  },
  isPrimary: true,
  isVisible: true,
  isActive: true,
  accountEmail: HOST_ACCOUNT_EMAIL,
};

const readOnlyGoogleCalendar = {
  ...googleCalendar,
  capabilities: {
    ...googleCalendar.capabilities,
    canWrite: false,
    canManage: false,
  },
};

const compassCalendar = {
  id: COMPASS_CALENDAR_ID,
  name: "Compass",
  description: "",
  timeZone: "America/Chicago",
  foregroundColor: "#000000",
  backgroundColor: "#ffffff",
  provider: "local",
  access: "owner",
  capabilities: {
    canReadAvailability: true,
    canReadDetails: true,
    canWrite: true,
    canManage: true,
    canWatchEvents: true,
    canInviteAttendees: true,
    conferenceKinds: [],
  },
  isPrimary: false,
  isVisible: true,
  isActive: true,
};

function monthKeyInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}`;
}

/** A slot later in the current UTC month, inside today's remaining hours when the month is ending. */
export function buildBookableSlot(durationMinutes = 30): {
  slotStart: string;
  slotEnd: string;
} {
  const now = new Date();
  const start = new Date(now);
  start.setUTCDate(now.getUTCDate() + 2);
  start.setUTCHours(12, 0, 0, 0);
  const sameUtcMonth =
    start.getUTCMonth() === now.getUTCMonth() &&
    start.getUTCFullYear() === now.getUTCFullYear();
  if (!sameUtcMonth || start.getTime() <= now.getTime()) {
    start.setTime(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        12,
        0,
        0,
        0,
      ),
    );
    if (
      start.getTime() <= now.getTime() ||
      start.getUTCMonth() !== now.getUTCMonth()
    ) {
      // Noon UTC is past. Stay on today rather than +2h, which is 12:00 AM
      // the next Berlin day on month-end evenings.
      start.setTime(now.getTime() + 20 * 60 * 1000);
      start.setUTCSeconds(0, 0);
      start.setUTCMilliseconds(0);
      const berlinNow = monthKeyInZone(now, "Europe/Berlin");
      if (
        start.getUTCMonth() === now.getUTCMonth() &&
        monthKeyInZone(start, "Europe/Berlin") !== berlinNow &&
        berlinNow === monthKeyInZone(now, "UTC")
      ) {
        start.setTime(now.getTime() + 60 * 1000);
        start.setUTCSeconds(0, 0);
        start.setUTCMilliseconds(0);
      }
      if (start.getUTCMonth() !== now.getUTCMonth()) {
        start.setTime(
          Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate(),
            23,
            59,
            0,
            0,
          ),
        );
      }
    }
  }
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  return { slotStart: start.toISOString(), slotEnd: end.toISOString() };
}

/** Distinct sibling on the same UTC date. Steps backward when +gap would cross midnight. */
export function buildSameDaySiblingSlot(
  slot: { slotStart: string; slotEnd: string },
  gapMinutes = 30,
  durationMinutes = 30,
): { slotStart: string; slotEnd: string } {
  const currentMs = Date.parse(slot.slotStart);
  const day = slot.slotStart.slice(0, 10);
  const dayStart = Date.parse(`${day}T00:00:00.000Z`);
  const lastStart = Date.parse(`${day}T23:59:00.000Z`);
  let siblingMs = currentMs + gapMinutes * 60 * 1000;
  if (siblingMs > lastStart || siblingMs === currentMs) {
    siblingMs = currentMs - gapMinutes * 60 * 1000;
  }
  if (siblingMs < dayStart) {
    siblingMs = dayStart;
  }
  const siblingStart = new Date(siblingMs);
  siblingStart.setUTCSeconds(0, 0);
  siblingStart.setUTCMilliseconds(0);
  return {
    slotStart: siblingStart.toISOString(),
    slotEnd: new Date(
      siblingStart.getTime() + durationMinutes * 60 * 1000,
    ).toISOString(),
  };
}

/**
 * Next Saturday at 15:00 UTC. 15:00 UTC stays Saturday in US and
 * European Playwright timezones.
 */
export function buildUpcomingSaturdaySlot(durationMinutes = 30): {
  slotStart: string;
  slotEnd: string;
} {
  const now = new Date();
  const start = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      15,
      0,
      0,
      0,
    ),
  );
  const daysUntilSaturday = (6 - start.getUTCDay() + 7) % 7;
  if (daysUntilSaturday === 0 && start.getTime() <= now.getTime()) {
    start.setUTCDate(start.getUTCDate() + 7);
  } else {
    start.setUTCDate(start.getUTCDate() + daysUntilSaturday);
  }
  if (start.getTime() <= now.getTime()) {
    start.setUTCDate(start.getUTCDate() + 7);
  }
  return {
    slotStart: start.toISOString(),
    slotEnd: new Date(
      start.getTime() + durationMinutes * 60 * 1000,
    ).toISOString(),
  };
}

export interface PublicBookingStubOptions {
  slug?: string;
  hostDisplayName?: string;
  durationMinutes?: number;
  slots?: Array<{ slotStart: string; slotEnd: string }>;
  bookable?: boolean;
  /** When true, GET /pages/:slug returns 404 (renamed or unknown address). */
  notFound?: boolean;
  enabled?: boolean;
  /** When set, POST /reservations returns this status instead of 200. */
  confirmStatus?: number;
  /** When set, the reservation POST waits until this resolves (for in-flight UI). */
  holdConfirm?: Promise<void>;
  /** When true, slot GETs return 500 until `slotFailGate.fail` is set false. */
  slotFailGate?: { fail: boolean };
  /** When set, the first slot GET waits until this resolves. */
  holdFirstSlots?: Promise<void>;
  /** Public GET reservation status. Defaults to confirmed. */
  reservationStatus?: "confirmed" | "cancelled";
  /** When true, GET /reservations/:id returns 404. */
  reservationNotFound?: boolean;
  /** When set, GET /reservations/:id returns this status instead of 200. */
  reservationGetStatus?: number;
  /** Confirmation permalink `?token=`. Defaults to `abc`; pass `""` for no token. */
  token?: string;
  guestName?: string;
  notes?: string | null;
  conference?: "meet" | "teams" | "none";
  createsGoogleMeet?: boolean;
  /** Owner inbox GET /owner/upcoming. Defaults to unauthorized (guest view). */
  ownerUpcomingMode?: "unauthorized" | "empty" | "list";
  /** Page `meetingTypes`. Omitted, the page looks like it did before types. */
  meetingTypes?: Array<{ id: string; label: string; durationMinutes: number }>;
  /** Query string for the first visit, e.g. `?type=type-deep`. */
  search?: string;
  ownerUpcomingReservations?: Array<{
    reservationId: string;
    guestName: string;
    guestEmail: string;
    slotStart: string;
    slotEnd: string;
    durationMinutes: number;
    meetLink: string | null;
  }>;
}

export interface CapturedBookingRequests {
  reservationPosts: Array<Record<string, unknown>>;
  reservationPatches: Array<Record<string, unknown>>;
  reschedulePosts: Array<Record<string, unknown>>;
  slotGets: number;
  reservationSlotGets: number;
  slotQueries: Array<{
    start: string | null;
    end: string | null;
    /** Present only when the page asked for a meeting type other than #1. */
    meetingTypeId?: string;
  }>;
}

function reservationPayload(input: {
  slotStart: string;
  guestTimeZone: string;
  durationMinutes: number;
  hostDisplayName: string;
  status: "confirmed" | "cancelled";
  bookingSlug: string;
  guestName: string;
  notes: string | null;
  conference?: "meet" | "teams" | "none";
  createsGoogleMeet?: boolean;
}) {
  const conference = input.conference ?? "meet";
  return {
    slotStart: input.slotStart,
    guestTimeZone: input.guestTimeZone,
    durationMinutes: input.durationMinutes,
    hostDisplayName: input.hostDisplayName,
    status: input.status,
    bookingSlug: input.bookingSlug,
    guestName: input.guestName,
    notes: input.notes,
    conference,
    createsGoogleMeet: input.createsGoogleMeet ?? conference === "meet",
  };
}

function applyReservationPatch(
  body: Record<string, unknown>,
  current: { guestName: string; notes: string | null },
): { guestName: string; notes: string | null } {
  const guestName =
    typeof body.name === "string" && body.name.trim().length > 0
      ? body.name.trim()
      : current.guestName;
  const notes = typeof body.notes === "string" ? body.notes : current.notes;
  return { guestName, notes };
}

/**
 * Stub public booking APIs for the shipped two-pane picker: month-window
 * slot GETs (filtered by `start`/`end`), day-scoped slot buttons, the
 * details step, confirmation permalink GET, guest details PATCH, and
 * cancel POST-on-confirm.
 */
export async function preparePublicBookingPage(
  page: Page,
  options: PublicBookingStubOptions = {},
): Promise<CapturedBookingRequests> {
  const slug = options.slug ?? "tylerdane";
  const captured: CapturedBookingRequests = {
    reservationPosts: [],
    reservationPatches: [],
    reschedulePosts: [],
    slotGets: 0,
    reservationSlotGets: 0,
    slotQueries: [],
  };
  const reservationId = "000000000000000000000099";
  const slot =
    options.slots?.[0] ?? buildBookableSlot(options.durationMinutes ?? 30);
  const slots = options.slots ?? [slot];
  const hostDisplayName = options.hostDisplayName ?? "Tyler Dane";
  const durationMinutes = options.durationMinutes ?? 30;
  const conference = options.conference ?? "meet";
  const createsGoogleMeet = options.createsGoogleMeet ?? conference === "meet";
  let guestName = options.guestName ?? "Guest User";
  let notes = options.notes ?? null;
  let postedSlotStart = slot.slotStart;
  let postedSlotEnd = slot.slotEnd;
  let postedTimeZone = "UTC";

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (path === `/api/booking/pages/${slug}` && request.method() === "GET") {
      if (options.notFound) {
        return route.fulfill(jsonResponse({ error: "not found" }, 404));
      }
      return route.fulfill(
        jsonResponse({
          hostDisplayName,
          durationMinutes,
          timeZone: "America/Chicago",
          enabled: options.enabled ?? true,
          maxHorizonDays: 60,
          conference,
          createsGoogleMeet,
          ...(options.meetingTypes
            ? { meetingTypes: options.meetingTypes }
            : {}),
        }),
      );
    }

    if (
      path === `/api/booking/pages/${slug}/owner/upcoming` &&
      request.method() === "GET"
    ) {
      const mode = options.ownerUpcomingMode ?? "unauthorized";
      if (mode === "unauthorized") {
        return route.fulfill(jsonResponse({}, 401));
      }
      if (mode === "empty") {
        return route.fulfill(jsonResponse({ reservations: [] }));
      }
      const defaults = [
        {
          reservationId: "507f1f77bcf86cd799439011",
          guestName: "Ada Lovelace",
          guestEmail: "ada@example.com",
          slotStart: "2026-10-31T13:00:00.000Z",
          slotEnd: "2026-10-31T13:30:00.000Z",
          durationMinutes: 30,
          meetLink: "https://meet.google.com/abc-defg-hij",
        },
        {
          reservationId: "507f1f77bcf86cd799439012",
          guestName: "Grace Hopper",
          guestEmail: "grace@example.com",
          slotStart: "2026-11-01T20:00:00.000Z",
          slotEnd: "2026-11-01T20:45:00.000Z",
          durationMinutes: 45,
          meetLink: null,
        },
        {
          reservationId: "507f1f77bcf86cd799439013",
          guestName: "Alan Turing",
          guestEmail: "alan@example.com",
          slotStart: "2026-11-03T16:00:00.000Z",
          slotEnd: "2026-11-03T17:00:00.000Z",
          durationMinutes: 60,
          meetLink: "https://meet.google.com/xyz-uvwx-rst",
        },
      ];
      return route.fulfill(
        jsonResponse({
          reservations: options.ownerUpcomingReservations ?? defaults,
        }),
      );
    }

    if (
      /^\/api\/booking\/pages\/[^/]+\/owner\/reservations\/[^/]+\/cancel$/.test(
        path,
      ) &&
      request.method() === "POST"
    ) {
      return route.fulfill(jsonResponse({ ok: true }));
    }

    if (
      path === `/api/booking/pages/${slug}/slots` &&
      request.method() === "GET"
    ) {
      captured.slotGets += 1;
      const windowStart = url.searchParams.get("start");
      const windowEnd = url.searchParams.get("end");
      const meetingTypeId = url.searchParams.get("meetingTypeId");
      captured.slotQueries.push({
        start: windowStart,
        end: windowEnd,
        ...(meetingTypeId ? { meetingTypeId } : {}),
      });
      if (options.holdFirstSlots && captured.slotGets === 1) {
        await options.holdFirstSlots;
      }
      if (options.slotFailGate?.fail) {
        return route.fulfill(jsonResponse({}, 500));
      }
      const startMs = windowStart ? Date.parse(windowStart) : Number.NaN;
      const endMs = windowEnd ? Date.parse(windowEnd) : Number.NaN;
      const slotsInWindow = slots.filter((entry) => {
        const slotMs = Date.parse(entry.slotStart);
        return slotMs >= startMs && slotMs < endMs;
      });
      return route.fulfill(
        jsonResponse({
          bookable: options.bookable ?? true,
          slots: slotsInWindow,
        }),
      );
    }

    if (
      path === `/api/booking/pages/${slug}/reservations` &&
      request.method() === "POST"
    ) {
      const body = request.postDataJSON() as Record<string, unknown>;
      captured.reservationPosts.push(body);
      if (options.holdConfirm) {
        await options.holdConfirm;
      }
      if (options.confirmStatus === 409) {
        return route.fulfill(jsonResponse({}, 409));
      }
      if (typeof body.guestName === "string") {
        guestName = body.guestName;
      }
      notes = typeof body.notes === "string" ? body.notes : null;
      if (typeof body.slotStart === "string") {
        postedSlotStart = body.slotStart;
      }
      if (typeof body.guestTimeZone === "string") {
        postedTimeZone = body.guestTimeZone;
      }
      return route.fulfill(
        jsonResponse({
          reservationId,
          slotStart: body.slotStart,
          slotEnd: postedSlotEnd,
          guestTimeZone: body.guestTimeZone,
          cancelUrl: `https://compasscalendar.com/meet/cancel/${reservationId}?token=abc`,
          rescheduleUrl: `https://compasscalendar.com/meet/reschedule/${reservationId}?token=abc`,
        }),
      );
    }

    if (
      path === `/api/booking/reservations/${reservationId}/slots` &&
      request.method() === "GET"
    ) {
      captured.reservationSlotGets += 1;
      const windowStart = url.searchParams.get("start");
      const windowEnd = url.searchParams.get("end");
      captured.slotQueries.push({
        start: windowStart,
        end: windowEnd,
      });
      const startMs = windowStart ? Date.parse(windowStart) : Number.NaN;
      const endMs = windowEnd ? Date.parse(windowEnd) : Number.NaN;
      const slotsInWindow = slots.filter((entry) => {
        const slotMs = Date.parse(entry.slotStart);
        return slotMs >= startMs && slotMs < endMs;
      });
      return route.fulfill(
        jsonResponse({
          bookable: options.bookable ?? true,
          slots: slotsInWindow,
        }),
      );
    }

    if (
      path === `/api/booking/reservations/${reservationId}/reschedule` &&
      request.method() === "POST"
    ) {
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
      captured.reschedulePosts.push(body);
      if (typeof body.slotStart === "string") {
        postedSlotStart = body.slotStart;
        const matched = slots.find(
          (entry) => entry.slotStart === body.slotStart,
        );
        postedSlotEnd =
          matched?.slotEnd ??
          new Date(
            Date.parse(postedSlotStart) + durationMinutes * 60 * 1000,
          ).toISOString();
      }
      if (typeof body.guestTimeZone === "string") {
        postedTimeZone = body.guestTimeZone;
      }
      return route.fulfill(
        jsonResponse({
          reservationId,
          slotStart: postedSlotStart,
          slotEnd: postedSlotEnd,
          guestTimeZone: postedTimeZone,
          durationMinutes,
          hostDisplayName,
          status: "confirmed",
          bookingSlug: slug,
        }),
      );
    }

    if (
      /^\/api\/booking\/reservations\/[^/]+$/.test(path) &&
      request.method() === "PATCH"
    ) {
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
      captured.reservationPatches.push(body);
      const next = applyReservationPatch(body, { guestName, notes });
      guestName = next.guestName;
      notes = next.notes;
      return route.fulfill(
        jsonResponse(
          reservationPayload({
            slotStart: postedSlotStart,
            guestTimeZone: postedTimeZone,
            durationMinutes,
            hostDisplayName,
            status: options.reservationStatus ?? "confirmed",
            bookingSlug: slug,
            guestName,
            notes,
            conference,
            createsGoogleMeet,
          }),
        ),
      );
    }

    if (
      /^\/api\/booking\/reservations\/[^/]+$/.test(path) &&
      request.method() === "GET"
    ) {
      if (publicReservationReadDenied(url)) {
        return route.fulfill(jsonResponse({}, 404));
      }
      if (options.reservationNotFound) {
        return route.fulfill(jsonResponse({}, 404));
      }
      return route.fulfill(
        jsonResponse(
          reservationPayload({
            slotStart: postedSlotStart,
            guestTimeZone: postedTimeZone,
            durationMinutes,
            hostDisplayName,
            status: options.reservationStatus ?? "confirmed",
            bookingSlug: slug,
            guestName,
            notes,
            conference,
            createsGoogleMeet,
          }),
        ),
      );
    }

    return route.fulfill(jsonResponse({}));
  });

  await page.goto(publicBookingAppUrl(`/meet/${slug}${options.search ?? ""}`), {
    waitUntil: "domcontentloaded",
  });
  if (options.notFound || options.enabled === false) {
    await expect(
      page.getByRole("heading", { name: "Meeting page not found" }),
    ).toBeVisible({ timeout: 15000 });
    return captured;
  }
  if (options.bookable === false) {
    await expect(
      page.getByRole("heading", { name: "Open times are paused" }),
    ).toBeVisible({ timeout: 15000 });
    return captured;
  }
  await expect(
    page.getByRole("heading", { name: "Meet with Tyler Dane" }),
  ).toBeVisible({ timeout: 15000 });
  // The h1 renders before the slots request settles, and while slots are
  // pending the picker shows a skeleton without the "Pick a time" heading.
  // A test that starts typing right away (Tab to the skip link, Enter) would
  // race that request: the skip link finds no target and focus goes nowhere.
  // Wait for the picker itself unless the test is deliberately observing the
  // pending, failed, or unavailable state.
  if (!options.slotFailGate && !options.holdFirstSlots) {
    await expect(
      page.getByRole("heading", { name: "Pick a time" }),
    ).toBeVisible();
  }

  return captured;
}

export async function preparePublicBookingConfirmedPage(
  page: Page,
  options: PublicBookingStubOptions & { reservationId?: string } = {},
): Promise<CapturedBookingRequests> {
  const reservationId = options.reservationId ?? "000000000000000000000099";
  const slot =
    options.slots?.[0] ?? buildBookableSlot(options.durationMinutes ?? 30);
  const hostDisplayName = options.hostDisplayName ?? "Tyler Dane";
  const durationMinutes = options.durationMinutes ?? 30;
  const slug = options.slug ?? "tylerdane";
  const conference = options.conference ?? "meet";
  const createsGoogleMeet = options.createsGoogleMeet ?? conference === "meet";
  let guestName = options.guestName ?? "Guest User";
  let notes = options.notes ?? null;
  const captured: CapturedBookingRequests = {
    reservationPosts: [],
    reservationPatches: [],
    reschedulePosts: [],
    slotGets: 0,
    reservationSlotGets: 0,
    slotQueries: [],
  };

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (
      /^\/api\/booking\/reservations\/[^/]+$/.test(path) &&
      request.method() === "PATCH"
    ) {
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
      captured.reservationPatches.push(body);
      const next = applyReservationPatch(body, { guestName, notes });
      guestName = next.guestName;
      notes = next.notes;
      return route.fulfill(
        jsonResponse(
          reservationPayload({
            slotStart: slot.slotStart,
            guestTimeZone: "UTC",
            durationMinutes,
            hostDisplayName,
            status: options.reservationStatus ?? "confirmed",
            bookingSlug: slug,
            guestName,
            notes,
            conference,
            createsGoogleMeet,
          }),
        ),
      );
    }

    if (
      /^\/api\/booking\/reservations\/[^/]+$/.test(path) &&
      request.method() === "GET"
    ) {
      if (publicReservationReadDenied(url)) {
        return route.fulfill(jsonResponse({}, 404));
      }
      if (options.reservationNotFound) {
        return route.fulfill(jsonResponse({}, 404));
      }
      if (options.reservationGetStatus) {
        return route.fulfill(jsonResponse({}, options.reservationGetStatus));
      }
      return route.fulfill(
        jsonResponse(
          reservationPayload({
            slotStart: slot.slotStart,
            guestTimeZone: "UTC",
            durationMinutes,
            hostDisplayName,
            status: options.reservationStatus ?? "confirmed",
            bookingSlug: slug,
            guestName,
            notes,
            conference,
            createsGoogleMeet,
          }),
        ),
      );
    }

    return route.fulfill(jsonResponse({}));
  });

  const token = options.token === undefined ? "abc" : options.token;
  const search = token.length > 0 ? `?token=${encodeURIComponent(token)}` : "";
  await page.goto(
    publicBookingAppUrl(`/meet/confirmed/${reservationId}${search}`),
    {
      waitUntil: "domcontentloaded",
    },
  );

  return captured;
}

export interface PublicBookingCancelStubOptions {
  reservationId?: string;
  token?: string;
  /** HTTP status for POST /reservations/:id/cancel. Default 200. */
  cancelStatus?: number;
  /** When set, the cancel POST waits until this resolves (for in-flight UI). */
  holdCancel?: Promise<void>;
  durationMinutes?: number;
  slotStart?: string;
  guestTimeZone?: string;
  hostDisplayName?: string;
  /** Public GET reservation status. Defaults to confirmed. */
  reservationStatus?: "confirmed" | "cancelled";
  /** When true, GET /reservations/:id returns 404. */
  reservationNotFound?: boolean;
  /** When set, GET /reservations/:id returns this status instead of 200. */
  reservationGetStatus?: number;
}

export interface CapturedCancelRequests {
  cancelPosts: Array<Record<string, unknown>>;
}

export async function preparePublicBookingCancelPage(
  page: Page,
  options: PublicBookingCancelStubOptions = {},
): Promise<CapturedCancelRequests> {
  const reservationId = options.reservationId ?? "000000000000000000000099";
  const token = options.token ?? "abc";
  const captured: CapturedCancelRequests = { cancelPosts: [] };

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (
      path === `/api/booking/reservations/${reservationId}` &&
      request.method() === "GET"
    ) {
      if (publicReservationReadDenied(url)) {
        return route.fulfill(jsonResponse({}, 404));
      }
      if (options.reservationNotFound) {
        return route.fulfill(jsonResponse({}, 404));
      }
      if (options.reservationGetStatus) {
        return route.fulfill(jsonResponse({}, options.reservationGetStatus));
      }
      const slot = buildBookableSlot(options.durationMinutes ?? 30);
      return route.fulfill(
        jsonResponse({
          slotStart: options.slotStart ?? slot.slotStart,
          guestTimeZone: options.guestTimeZone ?? "UTC",
          durationMinutes: options.durationMinutes ?? 30,
          hostDisplayName: options.hostDisplayName ?? "Tyler Dane",
          status: options.reservationStatus ?? "confirmed",
          bookingSlug: "tylerdane",
          guestName: "Guest User",
          notes: null,
        }),
      );
    }

    if (
      path === `/api/booking/reservations/${reservationId}/cancel` &&
      request.method() === "POST"
    ) {
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
      captured.cancelPosts.push(body);
      if (options.holdCancel) {
        await options.holdCancel;
      }
      const status = options.cancelStatus ?? 200;
      return route.fulfill(
        jsonResponse(status === 200 ? { ok: true } : {}, status),
      );
    }

    return route.fulfill(jsonResponse({}));
  });

  const search = token ? `?token=${encodeURIComponent(token)}` : "";
  await page.goto(
    publicBookingAppUrl(`/meet/cancel/${reservationId}${search}`),
    {
      waitUntil: "domcontentloaded",
    },
  );

  return captured;
}

export interface PublicBookingRescheduleStubOptions {
  reservationId?: string;
  token?: string;
  durationMinutes?: number;
  slots?: Array<{ slotStart: string; slotEnd: string }>;
  bookable?: boolean;
  /** HTTP status for POST /reservations/:id/reschedule. Default 200. */
  rescheduleStatus?: number;
  /** When set, the reschedule POST waits until this resolves (for in-flight UI). */
  holdReschedule?: Promise<void>;
  guestTimeZone?: string;
  hostDisplayName?: string;
  slug?: string;
  /** Public GET reservation status. Defaults to confirmed. */
  reservationStatus?: "confirmed" | "cancelled";
  /** When true, GET /reservations/:id returns 404. */
  reservationNotFound?: boolean;
  /** When set, GET /reservations/:id returns this status instead of 200. */
  reservationGetStatus?: number;
}

export interface CapturedRescheduleRequests {
  reschedulePosts: Array<Record<string, unknown>>;
  reservationSlotGets: number;
}

export async function preparePublicBookingReschedulePage(
  page: Page,
  options: PublicBookingRescheduleStubOptions = {},
): Promise<CapturedRescheduleRequests> {
  const reservationId = options.reservationId ?? "000000000000000000000099";
  const token = options.token ?? "abc";
  const slug = options.slug ?? "tylerdane";
  const durationMinutes = options.durationMinutes ?? 30;
  const hostDisplayName = options.hostDisplayName ?? "Tyler Dane";
  const reservationSlot =
    options.slots?.[0] ?? buildBookableSlot(durationMinutes);
  const alternateSlot =
    options.slots?.[1] ?? buildSameDaySiblingSlot(reservationSlot);
  const slots = options.slots ?? [reservationSlot, alternateSlot];
  let currentSlotStart = reservationSlot.slotStart;
  let currentSlotEnd = reservationSlot.slotEnd;
  let guestTimeZone = options.guestTimeZone ?? "UTC";
  const captured: CapturedRescheduleRequests = {
    reschedulePosts: [],
    reservationSlotGets: 0,
  };

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (path === `/api/booking/pages/${slug}` && request.method() === "GET") {
      return route.fulfill(
        jsonResponse({
          hostDisplayName,
          durationMinutes,
          timeZone: "America/Chicago",
          enabled: true,
          maxHorizonDays: 60,
        }),
      );
    }

    if (
      path === `/api/booking/reservations/${reservationId}` &&
      request.method() === "GET"
    ) {
      if (publicReservationReadDenied(url)) {
        return route.fulfill(jsonResponse({}, 404));
      }
      if (options.reservationNotFound) {
        return route.fulfill(jsonResponse({}, 404));
      }
      if (options.reservationGetStatus) {
        return route.fulfill(jsonResponse({}, options.reservationGetStatus));
      }
      return route.fulfill(
        jsonResponse({
          slotStart: currentSlotStart,
          guestTimeZone,
          durationMinutes,
          hostDisplayName,
          status: options.reservationStatus ?? "confirmed",
          bookingSlug: slug,
          guestName: "Guest User",
          notes: null,
        }),
      );
    }

    if (
      path === `/api/booking/reservations/${reservationId}/slots` &&
      request.method() === "GET"
    ) {
      captured.reservationSlotGets += 1;
      const windowStart = url.searchParams.get("start");
      const windowEnd = url.searchParams.get("end");
      const startMs = windowStart ? Date.parse(windowStart) : Number.NaN;
      const endMs = windowEnd ? Date.parse(windowEnd) : Number.NaN;
      const currentStartMs = Date.parse(currentSlotStart);
      const slotsInWindow = slots.filter((entry) => {
        const slotMs = Date.parse(entry.slotStart);
        if (slotMs === currentStartMs) {
          return false;
        }
        return slotMs >= startMs && slotMs < endMs;
      });
      return route.fulfill(
        jsonResponse({
          bookable: options.bookable ?? true,
          slots: slotsInWindow,
        }),
      );
    }

    if (
      path === `/api/booking/reservations/${reservationId}/reschedule` &&
      request.method() === "POST"
    ) {
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
      captured.reschedulePosts.push(body);
      if (options.holdReschedule) {
        await options.holdReschedule;
      }
      const status = options.rescheduleStatus ?? 200;
      if (status !== 200) {
        return route.fulfill(jsonResponse({}, status));
      }
      if (typeof body.slotStart === "string") {
        currentSlotStart = body.slotStart;
        const matched = slots.find(
          (entry) => entry.slotStart === body.slotStart,
        );
        currentSlotEnd =
          matched?.slotEnd ??
          new Date(
            Date.parse(currentSlotStart) + durationMinutes * 60 * 1000,
          ).toISOString();
      }
      if (typeof body.guestTimeZone === "string") {
        guestTimeZone = body.guestTimeZone;
      }
      return route.fulfill(
        jsonResponse({
          reservationId,
          slotStart: currentSlotStart,
          slotEnd: currentSlotEnd,
          guestTimeZone,
          durationMinutes,
          hostDisplayName,
          status: "confirmed",
          bookingSlug: slug,
        }),
      );
    }

    return route.fulfill(jsonResponse({}));
  });

  const search = token ? `?token=${encodeURIComponent(token)}` : "";
  await page.goto(
    publicBookingAppUrl(`/meet/reschedule/${reservationId}${search}`),
    {
      waitUntil: "domcontentloaded",
    },
  );

  if (options.bookable === false) {
    await expect(
      page.getByRole("heading", { name: "Open times are paused" }),
    ).toBeVisible({ timeout: 15000 });
  }

  return captured;
}

export interface HostBookingSettingsStubOptions {
  slug?: string;
  bookingUrl?: string;
  microsoftConnect?: boolean;
  appleConnect?: boolean;
  enabled?: boolean;
  /** When false, GET returns the setup shape with `suggestedSlug`. */
  configured?: boolean;
  /** When false, Settings > Booking shows the connect pills. */
  healthyConnection?: boolean;
  connectionState?:
    | "NOT_CONNECTED"
    | "RECONNECT_REQUIRED"
    | "IMPORTING"
    | "HEALTHY"
    | "ATTENTION";
  weeklyAvailability?: Array<{
    weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    start: string;
    end: string;
  }>;
  pageStatus?: {
    bookable: boolean;
    reasons: Array<Record<string, unknown>>;
  };
  /** When true, host calendars load but none are writable. */
  noWritableCalendars?: boolean;
  /** Fully mocked Compass plan for host payment tests. */
  billing?: "free" | "expired" | "pro";
  /** Fully mocked Stripe capability; no external account or charge. */
  payments?: "unavailable" | "not_connected" | "setup_required" | "ready";
  paymentTrial?: "available" | "active" | "expired" | "unavailable";
  /** Render the signed-in host form directly at /meetings. */
  standalone?: boolean;
  /** When false, stay on week view instead of opening Settings. */
  openSettings?: boolean;
  /** Saved `meetingTypes`. Omitted, the page has only type #1. */
  meetingTypes?: Array<{ id: string; label: string; durationMinutes: number }>;
  /** Mark welcome, showcase, and first-event as done so sidebar nudges can show. */
  completeOnboarding?: boolean;
}

export interface CapturedHostBookingRequests {
  putBodies: Array<Record<string, unknown>>;
  paymentActions: string[];
  hostMetadata: Record<string, unknown>;
  setGetPayload: (next: Record<string, unknown>) => void;
}

/** Rehydrate the mocked React session after navigation or a full reload;
 * the e2e API fixture is persistent, but there is no real SuperTokens cookie. */
export async function restoreSignedInBookingSettingsSession(
  page: Page,
  hostMetadata: Record<string, unknown>,
) {
  await page.waitForFunction(
    () =>
      (
        window as Window & {
          __COMPASS_E2E_HOOKS__?: { setAuthenticated: (v: boolean) => void };
        }
      ).__COMPASS_E2E_HOOKS__ !== undefined,
  );
  await page.evaluate(() => {
    (
      window as Window & {
        __COMPASS_E2E_HOOKS__?: { setAuthenticated: (v: boolean) => void };
      }
    ).__COMPASS_E2E_HOOKS__?.setAuthenticated(true);
  });

  await page.waitForFunction(() => {
    const bridge = (
      window as Window & {
        __COMPASS_E2E_STORE__?: { userMetadata?: unknown };
      }
    ).__COMPASS_E2E_STORE__;
    return Boolean(bridge?.userMetadata);
  });
  await page.evaluate((metadata) => {
    const bridge = (
      window as Window & {
        __COMPASS_E2E_STORE__?: {
          userMetadata?: { set: (metadata: unknown) => void };
        };
      }
    ).__COMPASS_E2E_STORE__;
    bridge?.userMetadata?.set(metadata);
  }, hostMetadata);
}

export async function prepareSignedInBookingSettingsPage(
  page: Page,
  options: HostBookingSettingsStubOptions = {},
): Promise<CapturedHostBookingRequests> {
  const slug = options.slug ?? "hostuser";
  const bookingUrl =
    options.bookingUrl ?? `https://compasscalendar.com/meet/${slug}`;
  const configured = options.configured ?? true;
  const connectionState =
    options.connectionState ??
    (options.healthyConnection === false ? "NOT_CONNECTED" : "HEALTHY");
  const healthyConnection = connectionState === "HEALTHY";
  const enabled = options.enabled ?? configured;
  const weeklyAvailability =
    options.weeklyAvailability ?? DEFAULT_WEEKLY_AVAILABILITY;

  await page.addInitScript(
    ({ accountEmail, completeOnboarding }) => {
      (
        window as Window & { __COMPASS_E2E_TEST__?: boolean }
      ).__COMPASS_E2E_TEST__ = true;
      localStorage.setItem(
        "compass.auth",
        JSON.stringify({
          hasAuthenticated: true,
          lastKnownEmail: accountEmail,
        }),
      );
      if (completeOnboarding) {
        localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
        localStorage.setItem(
          "compass.onboarding.has-seen-shortcut-showcase",
          "true",
        );
        localStorage.setItem(
          "compass.onboarding.first-event-done",
          "dismissed",
        );
      }
    },
    {
      accountEmail: HOST_ACCOUNT_EMAIL,
      completeOnboarding: options.completeOnboarding === true,
    },
  );

  const bookingPagePayload = {
    enabled,
    durationMinutes: 45,
    destinationCalendarId: BOOKING_CALENDAR_ID,
    blockingCalendarIds: [BOOKING_CALENDAR_ID],
    timeZone: "America/New_York",
    weeklyAvailability,
    minNoticeHours: 4,
    maxHorizonDays: 60,
    ...(options.meetingTypes ? { meetingTypes: options.meetingTypes } : {}),
  };

  const savedPageFields = {
    id: "000000000000000000000001",
    slug,
    hostUserId: "000000000000000000000002",
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    bookingUrl,
  };
  const setupPageFields = {
    isConfigured: false,
    suggestedSlug: slug,
  };
  let getPayload: Record<string, unknown> = configured
    ? { ...bookingPagePayload, ...savedPageFields }
    : { ...bookingPagePayload, enabled: false, ...setupPageFields };
  let trialState =
    options.paymentTrial ??
    (options.billing === "free"
      ? "available"
      : options.billing === "expired"
        ? "expired"
        : "unavailable");
  let trialEndsAt =
    trialState === "expired"
      ? new Date(Date.now() - 1000).toISOString()
      : new Date(Date.now() + 30 * 86_400_000).toISOString();
  const captured: CapturedHostBookingRequests = {
    putBodies: [],
    paymentActions: [],
    hostMetadata: {},
    setGetPayload: (next) => {
      getPayload = next;
    },
  };
  const hostMetadata = healthyConnection
    ? {
        connections: [
          {
            id: "e2e-connection-1",
            provider: "google" as const,
            state: "healthy",
            stateReason: null,
            lastSyncedAt: null,
            lastHealthyAt: null,
            accountEmail: HOST_ACCOUNT_EMAIL,
            connectionState: "HEALTHY" as const,
            canSuggestContacts: false,
          },
        ],
      }
    : connectionState === "RECONNECT_REQUIRED" ||
        connectionState === "IMPORTING" ||
        connectionState === "ATTENTION"
      ? {
          connections: [
            {
              id: "e2e-connection-1",
              provider: "google" as const,
              state:
                connectionState === "IMPORTING"
                  ? "importing"
                  : "actionRequired",
              stateReason: null,
              lastSyncedAt: null,
              lastHealthyAt: null,
              accountEmail: HOST_ACCOUNT_EMAIL,
              connectionState,
              canSuggestContacts: false,
            },
          ],
        }
      : {
          connections: [],
        };

  captured.hostMetadata = hostMetadata;

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (path.endsWith("/api/user/profile")) {
      return route.fulfill(
        jsonResponse({
          userId: "000000000000000000000002",
          email: HOST_ACCOUNT_EMAIL,
          name: "Host User",
          firstName: "Host",
          lastName: "User",
        }),
      );
    }

    if (path.endsWith("/api/calendars")) {
      const calendars = options.noWritableCalendars
        ? [readOnlyGoogleCalendar]
        : [googleCalendar, compassCalendar];
      return route.fulfill(jsonResponse({ calendars }));
    }

    if (path.endsWith("/api/event") && request.method() === "GET") {
      return route.fulfill(jsonResponse({ events: [] }));
    }

    if (options.billing && path.endsWith("/api/billing/status")) {
      return route.fulfill(
        jsonResponse({
          subscriptionStatus:
            options.billing === "pro"
              ? "active"
              : options.billing === "expired"
                ? "expired"
                : "awaiting_checkout",
          trialEndsAt: null,
          isReadOnly: options.billing !== "pro",
          cancelAtPeriodEnd: false,
        }),
      );
    }
    if (options.billing && path.endsWith("/api/billing/subscription")) {
      return route.fulfill(
        jsonResponse({
          subscriptionStatus:
            options.billing === "pro"
              ? "active"
              : options.billing === "expired"
                ? "expired"
                : "awaiting_checkout",
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          trialEndsAt: null,
          price: null,
          paymentMethod: null,
          invoices: [],
        }),
      );
    }
    if (path.endsWith("/api/booking/page/payment-trial")) {
      if (request.method() === "POST") {
        if (trialState !== "available" || options.payments !== "ready")
          return route.fulfill(jsonResponse({}, 403));
        trialState = "active";
        trialEndsAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
        captured.paymentActions.push("trial");
      }
      return route.fulfill(
        jsonResponse({
          state: trialState,
          ...(trialState === "active" || trialState === "expired"
            ? { endsAt: trialEndsAt }
            : {}),
        }),
      );
    }
    if (options.payments && path.endsWith("/api/booking/page/payments")) {
      if (request.method() === "GET")
        return route.fulfill(jsonResponse(options.payments));
      if (request.method() === "POST") {
        captured.paymentActions.push("onboard");
        return route.fulfill(
          jsonResponse({ url: "https://connect.stripe.com/setup/e2e" }),
        );
      }
    }

    if (
      path.endsWith("/api/booking/page/status") &&
      request.method() === "GET"
    ) {
      return route.fulfill(
        jsonResponse(options.pageStatus ?? { bookable: true, reasons: [] }),
      );
    }

    if (path.endsWith("/api/booking/page") && request.method() === "GET") {
      // The saved-page shape, which is what the real GET returns once a slug
      // exists. Returning the bare input shape here hid a bug where the
      // response-only keys rode into the strict PUT schema and killed every
      // save after the first.
      return route.fulfill(jsonResponse(getPayload));
    }

    if (path.endsWith("/api/booking/page") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      captured.putBodies.push(body);
      const nextSlug =
        typeof body.slug === "string" && body.slug.length > 0
          ? body.slug
          : slug;
      getPayload = {
        ...bookingPagePayload,
        ...savedPageFields,
        ...body,
        slug: nextSlug,
        bookingUrl: `https://compasscalendar.com/meet/${nextSlug}`,
      };
      return route.fulfill(jsonResponse(getPayload));
    }

    if (path.endsWith("/api/user/metadata")) {
      return route.fulfill(jsonResponse(hostMetadata));
    }

    if (path.endsWith("/api/config")) {
      return route.fulfill(
        jsonResponse({
          version: E2E_APP_CONFIG_VERSION,
          ...(options.billing && {
            billing: {
              isConfigured: true,
              enforcement: true,
              trialLengthDays: 7,
              publishableKey: "pk_test_e2e",
            },
          }),
          providers: {
            google: { signIn: true, connect: true },
            microsoft: {
              signIn: false,
              connect: Boolean(options.microsoftConnect) || !healthyConnection,
            },
            apple: {
              signIn: false,
              connect: Boolean(options.appleConnect) || !healthyConnection,
            },
          },
        }),
      );
    }

    return route.fulfill(jsonResponse({}));
  });

  await page.goto(options.standalone ? "/meetings" : "/week", {
    waitUntil: "domcontentloaded",
  });
  const heading = options.standalone
    ? page.getByRole("heading", { name: "Your meeting page" })
    : page.getByRole("heading", { level: 1 }).getByRole("button");
  await expect(heading).toBeVisible({ timeout: 15000 });

  await restoreSignedInBookingSettingsSession(page, hostMetadata);

  await page.keyboard.press("Escape");
  if (options.standalone || options.openSettings === false) {
    return captured;
  }

  await page.keyboard.press("ControlOrMeta+Comma");

  const settingsDialog = page.getByRole("dialog", { name: "Settings" });
  await expect(settingsDialog).toBeVisible({ timeout: 10000 });
  await page.evaluate(() => {
    document
      .querySelector<HTMLElement>('[data-settings-shortcut="nav-booking"]')
      ?.click();
  });
  if (connectionState === "RECONNECT_REQUIRED") {
    await expect(
      settingsDialog.getByRole("button", { name: "Reconnect Google Calendar" }),
    ).toBeVisible({ timeout: 15000 });
  } else if (!healthyConnection) {
    await expect(
      settingsDialog.getByRole("button", { name: "Connect Google Calendar" }),
    ).toBeVisible({ timeout: 15000 });
  } else if (!configured) {
    await expect(
      settingsDialog
        .locator("p.text-text-muted")
        .filter({ hasText: /^Step 1 of \d+$/ }),
    ).toBeVisible({ timeout: 15000 });
  } else {
    await expect(
      settingsDialog.getByRole("switch", { name: "Meeting page" }),
    ).toBeVisible({ timeout: 15000 });
  }

  return captured;
}

export interface GuestMeetingSetupHarness {
  putBodies: Array<Record<string, unknown>>;
  addressChecks: string[];
  billingActions: string[];
  /**
   * Stands in for a finished email sign-up (no reload): flips the session,
   * then loads the new host's connection, in the order the app sees them.
   * The sign-up form itself needs the real backend, so it is not driven here.
   */
  completeSignUp: () => Promise<void>;
}

/**
 * Signed-out visitor on `/?meetingSetup=1`, the link the `/meet` landing page
 * and every public page footer point at. The API is stubbed for the host the
 * visitor becomes after sign-up; PUTs with `takenSlug` answer SLUG_TAKEN.
 */
export const GUEST_MEETING_SETUP_HOST_USER_ID = "000000000000000000000002";

export async function prepareGuestMeetingSetup(
  page: Page,
  options: {
    takenSlug?: string;
    /** Mocked public check; undefined response represents a temporary failure. */
    addressAvailability?: (
      slug: string,
    ) => boolean | undefined | Promise<boolean | undefined>;
    signedUpAt?: string;
    trial?: "awaiting_checkout" | "expired";
    standalone?: boolean;
    fromConsultants?: boolean;
  } = {},
): Promise<GuestMeetingSetupHarness> {
  const putBodies: Array<Record<string, unknown>> = [];
  const addressChecks: string[] = [];
  // Until sign-up every authed route answers 401, as the real API does for a
  // visitor without a session. A blanket 200 reads as a live session.
  const billingActions: string[] = [];
  let trialStatus = options.trial as
    | "awaiting_checkout"
    | "expired"
    | "trialing"
    | undefined;
  let trialEndsAt: string | null =
    trialStatus === "expired" ? new Date(0).toISOString() : null;
  const trialBilling = () => ({
    subscriptionStatus: trialStatus,
    trialEndsAt,
    isReadOnly: trialStatus !== "trialing",
    cancelAtPeriodEnd: false,
    isCardlessTrial: trialEndsAt != null,
  });
  let signedIn = false;
  const hostSignedUpAt = options.signedUpAt ?? new Date().toISOString();
  const hostProfile = () => ({
    userId: GUEST_MEETING_SETUP_HOST_USER_ID,
    email: HOST_ACCOUNT_EMAIL,
    name: "Host User",
    firstName: "Host",
    lastName: "User",
    locale: "en-US",
    picture: "",
    signedUpAt: hostSignedUpAt,
  });
  const hostMetadata = {
    connections: [
      {
        id: "e2e-connection-1",
        provider: "google" as const,
        state: "healthy",
        stateReason: null,
        lastSyncedAt: null,
        lastHealthyAt: null,
        accountEmail: HOST_ACCOUNT_EMAIL,
        connectionState: "HEALTHY" as const,
        canSuggestContacts: false,
      },
    ],
  };

  if (options.trial) {
    await page.route("https://*.stripe.com/**", (route) => route.abort());
  }
  await page.addInitScript(() => {
    (
      window as Window & { __COMPASS_E2E_TEST__?: boolean }
    ).__COMPASS_E2E_TEST__ = true;
  });

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path.endsWith("/api/config")) {
      return route.fulfill(
        jsonResponse({
          version: E2E_APP_CONFIG_VERSION,
          ...(options.trial && {
            billing: {
              isConfigured: true,
              enforcement: true,
              trialLengthDays: 7,
              publishableKey: "pk_test_e2e",
            },
          }),
          providers: {
            google: { signIn: true, connect: true },
            microsoft: { signIn: false, connect: false },
            apple: { signIn: false, connect: false },
          },
        }),
      );
    }
    if (
      path.endsWith("/api/booking/address-availability") &&
      request.method() === "POST"
    ) {
      const { slug } = request.postDataJSON() as { slug: string };
      addressChecks.push(slug);
      const available = options.addressAvailability
        ? await options.addressAvailability(slug)
        : true;
      return route.fulfill(
        available === undefined
          ? jsonResponse({}, 503)
          : jsonResponse({ available }),
      );
    }
    if (!signedIn) {
      return route.fulfill(jsonResponse({ message: "unauthorised" }, 401));
    }
    if (options.trial && path.endsWith("/api/billing/status")) {
      return route.fulfill(jsonResponse(trialBilling()));
    }
    if (path.endsWith("/api/billing/trial/start")) {
      billingActions.push("trial");
      if (request.method() !== "POST" || trialStatus !== "awaiting_checkout") {
        return route.fulfill(jsonResponse({}, 409));
      }
      trialStatus = "trialing";
      trialEndsAt = new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000,
      ).toISOString();
      return route.fulfill(jsonResponse(trialBilling()));
    }
    if (path.endsWith("/api/billing/checkout/session")) {
      billingActions.push("checkout");
      return route.fulfill(jsonResponse({}, 503));
    }
    if (path.endsWith("/api/calendars")) {
      return route.fulfill(
        jsonResponse({ calendars: [googleCalendar, compassCalendar] }),
      );
    }
    if (path.endsWith("/api/event") && request.method() === "GET") {
      return route.fulfill(jsonResponse({ events: [] }));
    }
    if (path.endsWith("/api/booking/page") && request.method() === "GET") {
      return route.fulfill(
        jsonResponse({
          enabled: false,
          durationMinutes: 30,
          destinationCalendarId: BOOKING_CALENDAR_ID,
          blockingCalendarIds: [BOOKING_CALENDAR_ID],
          timeZone: "UTC",
          weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
          minNoticeHours: 4,
          maxHorizonDays: 60,
          isConfigured: false,
          suggestedSlug: "hostuser",
        }),
      );
    }
    if (path.endsWith("/api/booking/page") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      putBodies.push(body);
      // Meetings Free can publish independently of Calendar trial status.
      if (options.takenSlug != null && body.slug === options.takenSlug) {
        return route.fulfill(
          jsonResponse({ code: "SLUG_TAKEN", message: "taken" }, 409),
        );
      }
      return route.fulfill(
        jsonResponse({
          ...body,
          id: "000000000000000000000001",
          hostUserId: "000000000000000000000002",
          createdAt: new Date(0).toISOString(),
          updatedAt: new Date(0).toISOString(),
          bookingUrl: `https://compasscalendar.com/meet/${String(body.slug)}`,
        }),
      );
    }
    if (path.endsWith("/api/booking/page/status")) {
      return route.fulfill(jsonResponse({ bookable: true, reasons: [] }));
    }
    if (path.endsWith("/api/user/metadata")) {
      return route.fulfill(jsonResponse(hostMetadata));
    }
    if (path.endsWith("/api/user/profile")) {
      return route.fulfill(jsonResponse(hostProfile()));
    }
    if (path.endsWith("/api/user/reflection-preferences")) {
      return route.fulfill(
        jsonResponse({ available: true, paused: false, preferences: null }),
      );
    }
    return route.fulfill(jsonResponse({}));
  });

  if (options.fromConsultants) {
    await page.goto("/for/consultants", { waitUntil: "domcontentloaded" });
    await page
      .getByRole("link", { name: "Create your booking link" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/meetings(?:[?#]|$)/);
  } else {
    await page.goto(
      options.standalone ? "/meetings?meetingSetup=1" : "/?meetingSetup=1",
      { waitUntil: "domcontentloaded" },
    );
  }

  const completeSignUp = async () => {
    const profileLoaded = page.waitForResponse(
      (response) =>
        response.url().includes("/api/user/profile") && response.ok(),
    );
    signedIn = true;
    await page.waitForFunction(
      () =>
        (
          window as Window & {
            __COMPASS_E2E_HOOKS__?: { setAuthenticated: (v: boolean) => void };
          }
        ).__COMPASS_E2E_HOOKS__ !== undefined,
    );
    await page.evaluate(() => {
      (
        window as Window & {
          __COMPASS_E2E_HOOKS__?: { setAuthenticated: (v: boolean) => void };
        }
      ).__COMPASS_E2E_HOOKS__?.setAuthenticated(true);
    });
    await page.waitForFunction(() => {
      const bridge = (
        window as Window & {
          __COMPASS_E2E_STORE__?: { userMetadata?: unknown };
        }
      ).__COMPASS_E2E_STORE__;
      return Boolean(bridge?.userMetadata);
    });
    await page.evaluate((metadata) => {
      (
        window as Window & {
          __COMPASS_E2E_STORE__?: {
            userMetadata?: { set: (metadata: unknown) => void };
          };
        }
      ).__COMPASS_E2E_STORE__?.userMetadata?.set(metadata);
    }, hostMetadata);
    await profileLoaded;
  };

  return { putBodies, addressChecks, billingActions, completeSignUp };
}

/** Setup wizard forward action: step 1 may read "Use this address". */
export const SETUP_WIZARD_FORWARD_BUTTON = /^(Use this address|Continue)/;

/** Dispatches a DOM click for OverlayPanel buttons that re-render during Playwright clicks. */
export const dispatchClick = async (
  locator: import("@playwright/test").Locator,
) => {
  await locator.waitFor({ state: "attached", timeout: 10000 });
  await expect(locator).toBeEnabled();
  await locator.evaluate((el) => {
    (el as HTMLElement).click();
  });
};

/**
 * Sets an input's value through the prototype setter and dispatches `input`,
 * for the same OverlayPanel re-render quirk dispatchClick works around:
 * Playwright's fill leaves controlled inputs in this dialog unchanged.
 */
export const dispatchFill = async (
  locator: import("@playwright/test").Locator,
  value: string,
) => {
  await locator.waitFor({ state: "attached", timeout: 10000 });
  await expect(locator).toBeEditable();
  await locator.evaluate((el, nextValue) => {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    setter?.call(el, nextValue);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
};

/**
 * React maps `onBlur` to bubbling `focusout`. A native `blur` event does not
 * reach that listener, so hours-row commit (and similar) would never run.
 */
export const dispatchBlur = async (
  locator: import("@playwright/test").Locator,
) => {
  await locator.waitFor({ state: "attached", timeout: 10000 });
  await locator.evaluate((el) => {
    el.dispatchEvent(new Event("focusout", { bubbles: true }));
  });
};

/**
 * Settings hold-Mod chips appear on the initial Mod press (`holdMs: 0`).
 * This VM resolves Mod to Control; a second modifier cancels the hold.
 */
export const holdSettingsMod = async (page: Page) => {
  await page.keyboard.down("ControlOrMeta");
};

export const releaseSettingsMod = async (page: Page) => {
  await page.keyboard.up("ControlOrMeta");
};

const MEETING_NAV_CHIPS = ["1", "3", "4"] as const;
const REMOVED_MEETING_SECTION_CHIPS = ["5", "6", "7", "8", "9", "U"] as const;

/** Assert hold-Mod chips are only sidebar digits and the save bar Enter. */
export const expectMeetingShortcutChips = async (settingsDialog: Locator) => {
  for (const key of MEETING_NAV_CHIPS) {
    await expect(settingsDialog.getByText(key, { exact: true })).toBeVisible();
  }
  await expect(
    settingsDialog
      .getByRole("button", { name: "Save changes" })
      .getByText("Enter"),
  ).toBeVisible();
  for (const key of REMOVED_MEETING_SECTION_CHIPS) {
    await expect(settingsDialog.getByText(key, { exact: true })).toHaveCount(0);
  }
};

export function formatSlotButtonLabel(
  slotStart: string,
  timeZone = "UTC",
): RegExp {
  const time = new Intl.DateTimeFormat(undefined, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(slotStart));
  const escaped = time.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(escaped, "i");
}

export function formatSlotWhenLabel(
  slotStart: string,
  timeZone = "UTC",
): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(slotStart));
}

export function formatMonthDayButtonLabel(
  slotStart: string,
  timeZone = "UTC",
): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(slotStart));
}

/** Matches the anchors `parseBookingEventLinks` expects on booked events. */
export const BOOKED_MEETING_RESERVATION_ID = "507f1f77bcf86cd799439011";
export const BOOKED_MEETING_CANCEL_TOKEN = "plain-guest-token";

export function bookedMeetingDescription(
  reservationId = BOOKED_MEETING_RESERVATION_ID,
  token = BOOKED_MEETING_CANCEL_TOKEN,
): string {
  const cancelUrl = publicBookingAppUrl(
    `/meet/cancel/${reservationId}?token=${encodeURIComponent(token)}`,
  );
  const rescheduleUrl = publicBookingAppUrl(
    `/meet/reschedule/${reservationId}?token=${encodeURIComponent(token)}`,
  );
  return `<a href="${cancelUrl}">Cancel</a> | <a href="${rescheduleUrl}">Reschedule</a>`;
}
