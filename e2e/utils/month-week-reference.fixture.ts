import { expect, type Page } from "@playwright/test";
import { composeOccurrenceIdFromSchedule } from "@core/util/occurrence-id";
import { getViewSwitcherButton } from "./event-test-utils";
import { type LocalEventSeed, seedLocalEvents } from "./local-event-seed.util";
import { E2E_APP_CONFIG_VERSION } from "./test-constants";

export const MONTH_REFERENCE_CLOCK = new Date("2026-05-05T20:00:00.000Z");
export const MONTH_REFERENCE_TIME_ZONE = "UTC";

export const monthReferenceDates = {
  packed: "2026-05-04",
  crowded: "2026-05-05",
  spread: "2026-05-06",
  firstOccurrence: "2026-05-03",
  hidden: "2026-05-07",
  overnightStart: "2026-05-07",
  overnightEnd: "2026-05-08",
  tripStart: "2026-05-09",
  tripContinuation: "2026-05-10",
  tripEnd: "2026-05-12",
  quiet: "2026-05-19",
  empty: "2026-08-11",
} as const;

const dateTime = (date: string, time: string) => `${date}T${time}:00.000Z`;
const id = (value: number) => value.toString(16).padStart(24, "0");
const seriesId = id(5);
const originalOccurrenceId = (date: string) =>
  composeOccurrenceIdFromSchedule(seriesId, {
    kind: "timed",
    start: dateTime(date, "15:00"),
  });

export const monthReferenceEventIds = {
  packed: [id(11), id(12), id(13)],
  spread: [id(21), id(22), id(23)],
  crowded: Array.from({ length: 11 }, (_, index) => id(31 + index)),
  trip: id(3),
  overnight: id(4),
  series: seriesId,
  editedOccurrence: originalOccurrenceId(monthReferenceDates.crowded),
  hiddenOccurrence: originalOccurrenceId(monthReferenceDates.hidden),
  firstOccurrence: originalOccurrenceId(monthReferenceDates.firstOccurrence),
} as const;

export const monthReferenceTitles = {
  trip: "Conference trip",
  overnight: "Overnight handoff",
  editedOccurrence: "Review, moved earlier",
  series: "Daily review",
  packed: ["Packed: stand-up", "Packed: design", "Packed: delivery"],
  spread: ["Spread: stand-up", "Spread: design", "Spread: delivery"],
} as const;

const details = (eventId: string, title: string) => ({
  id: eventId,
  content: { kind: "details", title, description: "" },
  recurrence: { kind: "single" },
  createdAt: "2026-04-26T12:00:00.000Z",
  updatedAt: null,
});

const timed = (
  eventId: string,
  title: string,
  date: string,
  start: string,
  end: string,
  endDate = date,
) => ({
  ...details(eventId, title),
  schedule: {
    kind: "timed",
    start: dateTime(date, start),
    end: dateTime(endDate, end),
    timeZone: MONTH_REFERENCE_TIME_ZONE,
  },
});

const allDay = (
  eventId: string,
  title: string,
  start: string,
  end: string,
) => ({
  ...details(eventId, title),
  schedule: { kind: "allDay", start, end },
});

const crowdedDay = monthReferenceDates.crowded;
const series = {
  ...timed(
    seriesId,
    monthReferenceTitles.series,
    monthReferenceDates.firstOccurrence,
    "15:00",
    "15:30",
  ),
  recurrence: {
    kind: "series",
    rules: ["RRULE:FREQ=DAILY;INTERVAL=2;COUNT=3"],
  },
};

const editedOccurrence = {
  ...timed(
    monthReferenceEventIds.editedOccurrence,
    monthReferenceTitles.editedOccurrence,
    crowdedDay,
    "14:00",
    "14:30",
  ),
  recurrence: { kind: "occurrence", seriesId },
};

const timedMeetings = (scenario: "packed" | "spread", hours: number[]) =>
  hours.map((start, index) =>
    timed(
      monthReferenceEventIds[scenario][index]!,
      monthReferenceTitles[scenario][index]!,
      monthReferenceDates[scenario],
      `${String(start).padStart(2, "0")}:00`,
      `${String(start + 1).padStart(2, "0")}:00`,
    ),
  );

const singleEvents = [
  ...timedMeetings("packed", [9, 10, 11]),
  ...timedMeetings("spread", [9, 13, 17]),
  ...monthReferenceEventIds.crowded
    .slice(0, 3)
    .map((eventId, index) =>
      allDay(
        eventId,
        `Crowded: all-day ${index + 1}`,
        crowdedDay,
        monthReferenceDates.spread,
      ),
    ),
  ...monthReferenceEventIds.crowded
    .slice(3)
    .map((eventId, index) =>
      timed(
        eventId,
        `Crowded: meeting ${index + 1}`,
        crowdedDay,
        `${String(index + 8).padStart(2, "0")}:00`,
        `${String(index + 8).padStart(2, "0")}:30`,
      ),
    ),
  allDay(
    monthReferenceEventIds.trip,
    monthReferenceTitles.trip,
    monthReferenceDates.tripStart,
    monthReferenceDates.tripEnd,
  ),
  timed(
    monthReferenceEventIds.overnight,
    monthReferenceTitles.overnight,
    monthReferenceDates.overnightStart,
    "23:00",
    "01:00",
    monthReferenceDates.overnightEnd,
  ),
] satisfies LocalEventSeed[];

export async function prepareMonthReferencePage(
  page: Page,
  sidebarOpen: boolean,
) {
  await page.clock.install({ time: MONTH_REFERENCE_CLOCK });
  await page.addInitScript(
    ({ hidden, open }) => {
      localStorage.setItem("compass.view.sidebar-open", String(open));
      localStorage.setItem("compass.events.hidden-ids", JSON.stringify(hidden));
    },
    { hidden: [monthReferenceEventIds.hiddenOccurrence], open: sidebarOpen },
  );
}

/** Anonymous mode uses one local calendar; let Compass expand the series. */
export async function seedMonthReferenceLocalEvents(page: Page) {
  await seedLocalEvents(page, [...singleEvents, series, editedOccurrence], {
    replaceAll: true,
  });
}

const calendarIds = [id(91), id(92)] as const;
export const monthReferenceCalendarNames = ["Compass Work", "Compass Home"];

const calendars = calendarIds.map((calendarId, index) => ({
  id: calendarId,
  name: monthReferenceCalendarNames[index],
  description: "",
  timeZone: MONTH_REFERENCE_TIME_ZONE,
  foregroundColor: "#ffffff",
  backgroundColor: index === 0 ? "#4285f4" : "#34a853",
  provider: "google",
  access: index === 0 ? "owner" : "reader",
  accountEmail: "month-reference@example.invalid",
  capabilities: {
    canReadAvailability: true,
    canReadDetails: true,
    canWrite: index === 0,
    canManage: index === 0,
    canWatchEvents: true,
    canInviteAttendees: index === 0,
    conferenceKinds: index === 0 ? ["meet"] : [],
  },
  isPrimary: index === 0,
  isVisible: true,
  isActive: true,
}));

const projectedEvents = [
  ...singleEvents,
  ...[monthReferenceDates.firstOccurrence, monthReferenceDates.hidden].map(
    (date) => ({
      ...timed(
        originalOccurrenceId(date),
        monthReferenceTitles.series,
        date,
        "15:00",
        "15:30",
      ),
      recurrence: { kind: "occurrence", seriesId },
    }),
  ),
  series,
  editedOccurrence,
].map((event, index) => ({
  ...event,
  calendarId:
    event.recurrence.kind === "single"
      ? calendarIds[index % 2]
      : calendarIds[0],
}));

function eventsForRange(query: URLSearchParams) {
  const start = query.get("start");
  const end = query.get("end");
  if (!(start && end)) return [];
  const requestedIds = query.get("calendarIds")?.split(",");
  const events = projectedEvents.filter(
    ({ calendarId, recurrence, schedule }) => {
      if (requestedIds && !requestedIds.includes(calendarId!)) return false;
      if (recurrence.kind === "series") return false;
      if (schedule.kind === "allDay") {
        return (
          schedule.start < end.slice(0, 10) && schedule.end > start.slice(0, 10)
        );
      }
      return (
        Date.parse(schedule.start) < Date.parse(end) &&
        Date.parse(schedule.end) > Date.parse(start)
      );
    },
  );
  // The list contract joins the master alongside its range-bound occurrences.
  return events.some((event) => event.recurrence.kind === "occurrence")
    ? [...events, projectedEvents.find(({ id }) => id === seriesId)!]
    : events;
}

/** Route-stubbed remote reads add the second calendar without any real login. */
export async function setupMonthReferenceCalendarPage(
  page: Page,
  path: string,
  { sidebarOpen = true }: { sidebarOpen?: boolean } = {},
) {
  await prepareMonthReferencePage(page, sidebarOpen);
  await page.addInitScript(() => {
    const testWindow = window as Window & { __COMPASS_E2E_TEST__?: boolean };
    testWindow.__COMPASS_E2E_TEST__ = true;
    // This fixture represents an existing signed-in profile. Skip local demo
    // boot so it cannot invalidate signed-in range reads while we count them.
    localStorage.setItem("compass.migration.demo-data-seed-v2", "completed");
    localStorage.setItem(
      "compass.auth",
      JSON.stringify({
        hasAuthenticated: true,
        lastKnownEmail: "month-reference@example.invalid",
        shouldPromptSignUpAfterAnonymousCalendarChange: false,
      }),
    );
  });

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (route.request().method() !== "GET") {
      return route.fulfill({ status: 405 });
    }
    if (path === "/api/events/stream") {
      return route.fulfill({
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache",
        },
        body: "retry: 5000\n\n: keep-alive\n\n",
      });
    }
    const json =
      path === "/api/event"
        ? { events: eventsForRange(url.searchParams) }
        : path === "/api/calendars"
          ? { calendars }
          : path === "/api/user/hidden-events"
            ? { hiddenEventIds: [monthReferenceEventIds.hiddenOccurrence] }
            : path === "/api/user/metadata"
              ? { connections: [] }
              : path === "/api/config"
                ? { version: E2E_APP_CONFIG_VERSION }
                : {};
    return route.fulfill({ json, headers: { "cache-control": "no-store" } });
  });

  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(getViewSwitcherButton(page)).toBeVisible();
  await page.waitForFunction(() => "__COMPASS_E2E_HOOKS__" in window);
  await page.evaluate(() => {
    const testWindow = window as Window & {
      __COMPASS_E2E_HOOKS__?: { setAuthenticated: (value: boolean) => void };
    };
    testWindow.__COMPASS_E2E_HOOKS__?.setAuthenticated(true);
  });
}
