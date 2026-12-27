import { expect, type Page, test } from "@playwright/test";
import dayjs from "@core/util/date/dayjs";
import { composeOccurrenceId } from "@core/util/occurrence-id";
import {
  ensureSidebarOpen,
  getViewSwitcherButton,
  openTimedEventFormWithKeyboard,
} from "../utils/event-test-utils";
import { E2E_APP_CONFIG_VERSION } from "../utils/test-constants";

// Wide enough for all 7 week columns (track needs GRID_MARGIN_LEFT +
// 7 * DAY_COLUMN_MIN_USABLE_WIDTH beside the sidebar). At the default
// 1280px, bare /week shows a 6-day Sun-Fri window anchored on the week
// start, which EXCLUDES today whenever today is Saturday (UTC) — the
// today-anchored fixtures below then never render and every assertion on
// them fails. Full width keeps "the default week view always includes
// today" true on every weekday.
test.use({ viewport: { width: 1600, height: 900 } });

// Fixtures. CalendarSchema/EventSchema (packages/core/src/types) are zod
// strictObjects - an extra or missing field fails parsing client-side and
// the app renders nothing, so every fixture below is a full, honest member
// of those shapes. IDs are 24-char hex (ObjectId format). Event times anchor
// on "today" so the default week view (dayjs().startOf("week"), always
// including today at full width - see the viewport note above) renders them
// without knowing the week-start convention.

const objectId = (seed: string) => seed.repeat(24);

const CALENDAR_A_ID = objectId("a");
const CALENDAR_B_ID = objectId("b");
const CALENDAR_LOCAL_ID = objectId("c");
const CALENDAR_MS_ID = objectId("d");
const EVENT_A_ID = objectId("1");
const EVENT_B_ID = objectId("2");

const CALENDAR_A_NAME = "Acme Work";
const CALENDAR_B_NAME = "Design Team";
const LOCAL_CALENDAR_NAME = "Local";
const CALENDAR_MS_NAME = "Focus";
const MICROSOFT_ACCOUNT_EMAIL = "user@outlook.com";
const GOOGLE_ACCOUNT_EMAIL = "e2e@example.com";

const EVENT_A_TITLE = "Team sync";
const EVENT_B_TITLE = "Reader event";
const BIRTHDAY_SERIES_ID = objectId("4");
const BIRTHDAY_TITLE = "Lara Jonson birthday";

const TIME_ZONE = "America/Denver";

const CAPABILITIES = {
  owner: {
    canReadAvailability: true,
    canReadDetails: true,
    canWrite: true,
    canManage: true,
    canWatchEvents: true,
    canInviteAttendees: true,
    conferenceKinds: ["meet"],
  },
  reader: {
    canReadAvailability: true,
    canReadDetails: true,
    canWrite: false,
    canManage: false,
    canWatchEvents: true,
    canInviteAttendees: false,
    conferenceKinds: [],
  },
};

function calendar(overrides: {
  id: string;
  name: string;
  timeZone: string | null;
  backgroundColor: string;
  provider: "local" | "google" | "microsoft";
  access: "owner" | "reader";
  isPrimary: boolean;
  isVisible: boolean;
  accountEmail?: string;
}) {
  const base = CAPABILITIES[overrides.access];
  return {
    ...overrides,
    description: "",
    foregroundColor: "#ffffff",
    capabilities: {
      ...base,
      conferenceKinds:
        overrides.access !== "owner"
          ? []
          : overrides.provider === "google"
            ? ["meet"]
            : overrides.provider === "microsoft"
              ? ["teams"]
              : [],
    },
    isActive: true,
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

// Format an instant in the fixture calendar zone (matches pinned/hint Denver).
function toOffsetDateTime(date: Date): string {
  return dayjs(date).tz(TIME_ZONE).format();
}

// Today at `minutesFromMidnight` in the fixture calendar zone so day/week
// views anchored on the effective calendar day still render the events.
function todayAtMinutes(minutesFromMidnight: number): Date {
  return dayjs()
    .tz(TIME_ZONE)
    .startOf("day")
    .add(minutesFromMidnight, "minute")
    .toDate();
}

function buildEvent(
  id: string,
  calendarId: string,
  title: string,
  startHour: number,
  // A tall-enough card keeps click/drag targets clear of the (invisible,
  // still hit-testable) resize handles pinned to its top/bottom edges.
  durationMinutes = 90,
) {
  const startMinutes = startHour * 60;
  return {
    id,
    calendarId,
    content: { kind: "details", title, description: "" },
    schedule: {
      kind: "timed",
      start: toOffsetDateTime(todayAtMinutes(startMinutes)),
      end: toOffsetDateTime(todayAtMinutes(startMinutes + durationMinutes)),
      timeZone: TIME_ZONE,
    },
    recurrence: { kind: "single" },
    createdAt: toOffsetDateTime(new Date()),
    updatedAt: null,
  };
}

function buildAllDayEvent(
  id: string,
  calendarId: string,
  title: string,
  startYmd: string,
  icalUid?: string,
  recurrence:
    | { kind: "single" }
    | { kind: "series"; rules: string[] }
    | { kind: "occurrence"; seriesId: string } = { kind: "single" },
) {
  const [year, month, day] = startYmd.split("-").map(Number);
  const end = new Date(year!, month! - 1, day! + 1);
  const endYmd = `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
  return {
    id,
    calendarId,
    content: { kind: "details", title, description: "" },
    schedule: { kind: "allDay", start: startYmd, end: endYmd },
    recurrence,
    createdAt: toOffsetDateTime(new Date()),
    updatedAt: null,
    ...(icalUid ? { icalUid } : {}),
  };
}

type FixtureEvent =
  | ReturnType<typeof buildEvent>
  | ReturnType<typeof buildAllDayEvent>;

const DEFAULT_EVENTS: FixtureEvent[] = [
  buildEvent(EVENT_A_ID, CALENDAR_A_ID, EVENT_A_TITLE, 9),
  buildEvent(EVENT_B_ID, CALENDAR_B_ID, EVENT_B_TITLE, 13),
];

type FixtureCalendar = ReturnType<typeof calendar>;

function microsoftCalendar(): FixtureCalendar {
  return calendar({
    id: CALENDAR_MS_ID,
    name: CALENDAR_MS_NAME,
    timeZone: TIME_ZONE,
    backgroundColor: "#0078D4",
    provider: "microsoft",
    access: "owner",
    isPrimary: true,
    isVisible: true,
    accountEmail: MICROSOFT_ACCOUNT_EMAIL,
  });
}

function microsoftConnectionSummary() {
  return {
    id: "e2e-microsoft-connection",
    provider: "microsoft" as const,
    state: "healthy",
    stateReason: null,
    lastSyncedAt: null,
    lastHealthyAt: null,
    accountEmail: MICROSOFT_ACCOUNT_EMAIL,
    connectionState: "HEALTHY" as const,
    canSuggestContacts: false,
  };
}

function buildCalendars(extra: FixtureCalendar[] = []) {
  // Server isVisible is ignored by the web (S39 A2 overlays localStorage).
  return [
    calendar({
      id: CALENDAR_A_ID,
      name: CALENDAR_A_NAME,
      timeZone: TIME_ZONE,
      backgroundColor: "#4285f4",
      provider: "google",
      access: "owner",
      isPrimary: true,
      isVisible: true,
      accountEmail: GOOGLE_ACCOUNT_EMAIL,
    }),
    calendar({
      id: CALENDAR_B_ID,
      name: CALENDAR_B_NAME,
      timeZone: TIME_ZONE,
      backgroundColor: "#34a853",
      provider: "google",
      access: "reader",
      isPrimary: false,
      isVisible: true,
      accountEmail: GOOGLE_ACCOUNT_EMAIL,
    }),
    calendar({
      id: CALENDAR_LOCAL_ID,
      name: LOCAL_CALENDAR_NAME,
      timeZone: null,
      backgroundColor: "#9aa0a6",
      provider: "local",
      access: "owner",
      isPrimary: false,
      isVisible: true,
    }),
    ...extra,
  ];
}

interface CalendarExperienceHarness {
  mutationRequests: { method: string; pathname: string }[];
}

type CompassE2EWindow = Window & {
  __COMPASS_E2E_TEST__?: boolean;
  __COMPASS_E2E_HOOKS__?: { setAuthenticated: (value: boolean) => void };
};

async function waitForCalendarExperienceReady(page: Page) {
  await getViewSwitcherButton(page).waitFor({
    state: "visible",
    timeout: 15000,
  });

  await page.waitForFunction(
    () => (window as CompassE2EWindow).__COMPASS_E2E_HOOKS__ !== undefined,
  );

  // useSSEConnection.ts invalidates calendars and metadata when `authenticated`
  // flips. Pin the post-auth refetch so CalendarSelect never opens on the
  // anonymous sentinel or mid-invalidation empty state.
  const remoteCalendarsReady = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      response.url().includes("/api/calendars") &&
      response.ok(),
    { timeout: 15_000 },
  );

  await page.evaluate(() => {
    (window as CompassE2EWindow).__COMPASS_E2E_HOOKS__?.setAuthenticated(true);
  });

  await remoteCalendarsReady;

  // Fixture calendars use real names; the anonymous sentinel labels its row
  // "Compass" and must not be treated as schedule-ready.
  await expect(
    page.locator("#sidebar").getByText(CALENDAR_A_NAME).first(),
  ).toBeVisible({
    timeout: 15_000,
  });
}

async function waitForEventFormCalendarSelectReady(page: Page) {
  const form = page.getByRole("form");
  const trigger = form.getByRole("combobox", { name: /^Calendar:/ });
  await expect(trigger).toBeVisible({ timeout: 10_000 });
  await expect(trigger).toBeEnabled();
  await expect(trigger).not.toHaveAttribute("aria-busy", "true");
}

function gridEventCard(page: Page, title: string, hidden: boolean) {
  // Require the calendar suffix so a leftover draft overlay (no calendar
  // identity) cannot match the same title as the committed grid card.
  const prefix = hidden ? "^Hidden Timed event: " : "^Timed event: ";
  return page.locator("#mainGrid").getByRole("button", {
    name: new RegExp(`${prefix}${title}.*calendar`),
  });
}

function allDayEventCard(page: Page, title: string, hidden: boolean) {
  const prefix = hidden ? "^Hidden " : "^";
  return page.locator("#allDayRow").getByRole("button", {
    name: new RegExp(`${prefix}(Recurring )?All-day event: ${title}`, "i"),
  });
}

async function expectAllDayEventHidden(page: Page, title: string) {
  await expect(allDayEventCard(page, title, false)).toHaveCount(0);
  const strip = allDayEventCard(page, title, true);
  await expect(strip).toBeVisible();
  await expect
    .poll(async () => (await strip.boundingBox())?.width ?? 999)
    .toBeLessThan(12);
}

async function focusAllDayBirthdayWithKeyboard(page: Page) {
  const timedAnchor = page
    .locator("#mainGrid")
    .getByRole("button", { name: EVENT_A_TITLE })
    .last();
  await timedAnchor.focus();
  const birthday = allDayEventCard(page, BIRTHDAY_TITLE, false);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await page.keyboard.press("ArrowUp");
    if (await birthday.evaluate((node) => node === document.activeElement)) {
      return birthday;
    }
  }
  throw new Error("Could not keyboard-focus the all-day birthday card");
}

async function expectEventCardWidth(
  page: Page,
  title: string,
  hidden: boolean,
) {
  const card = gridEventCard(page, title, hidden);
  await expect(card).toBeVisible();
  // Hidden strips render at HIDDEN_EVENT_STRIP_WIDTH (8px); full cards are
  // much wider. A single boundingBox read can land mid-toggle before React
  // Query + layout settle, so poll until the strip vs card width holds.
  if (hidden) {
    await expect
      .poll(async () => (await card.boundingBox())?.width ?? 999)
      .toBeLessThan(12);
  } else {
    await expect
      .poll(async () => (await card.boundingBox())?.width ?? 0)
      .toBeGreaterThan(12);
  }
  return card;
}

async function hideFocusedEventViaMenu(page: Page) {
  await page.keyboard.press(".");
  const hideItem = page
    .getByRole("menu")
    .getByRole("menuitem", { name: "Hide", exact: true });
  await expect(hideItem).toBeVisible();
  // Enter, not click: a pointer click on the item can fall through to the
  // grid after the menu unmounts and open a draft overlay on the same slot.
  await hideItem.focus();
  await page.keyboard.press("Enter");
}

/** Pin which hidden-events PUT we wait for. Any PUT matcher can satisfy on a
 *  late unhide request from an earlier `x` toggle (merge queue run 42706557164). */
function waitForHiddenEventPut(page: Page, eventId: string, hidden: boolean) {
  return page.waitForRequest((req) => {
    if (
      req.method() !== "PUT" ||
      !req.url().includes("/api/user/hidden-events")
    ) {
      return false;
    }
    const body = req.postDataJSON() as {
      eventId?: unknown;
      hidden?: unknown;
    };
    return body.eventId === eventId && body.hidden === hidden;
  });
}

// Playwright's page.keyboard.press is unreliable for bare letters in headless
// Chromium on Linux. Dispatch a real keydown on the focused card instead.
async function pressBareLetterOnFocusedCard(page: Page, letter: string) {
  await page.evaluate((key) => {
    const target = document.activeElement ?? document;
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
  }, letter);
}

/**
 * Sets up the packet-08 authenticated experience over route-stubbed APIs: an
 * e2e-mode window flag (skips the real SuperTokens check), a pre-seeded
 * "has authenticated before" flag (so the event repository targets the
 * remote API instead of IndexedDB - see event.repository.factory.ts), and
 * handlers for every endpoint the calendar sidebar/CalendarSelect/read-only
 * form/availability query touch. Visibility is client-owned (S39 A2): the
 * event list returns every fixture event; the web filters via localStorage.
 * Hidden-event ids persist in this harness across reload so GET/PUT
 * `/api/user/hidden-events` round-trips like the real backend.
 */
async function setupCalendarExperiencePage(
  page: Page,
  events: FixtureEvent[] = DEFAULT_EVENTS,
  options: {
    extraCalendars?: FixtureCalendar[];
    metadata?: Record<string, unknown>;
    microsoftConnect?: boolean;
  } = {},
): Promise<CalendarExperienceHarness> {
  const harness: CalendarExperienceHarness = {
    mutationRequests: [],
  };
  const extraCalendars = options.extraCalendars ?? [];
  const hasMicrosoft = extraCalendars.some(
    (entry) => entry.provider === "microsoft",
  );
  const metadata = options.metadata ?? {
    connections: [
      {
        id: "e2e-conn",
        provider: "google",
        state: "healthy",
        stateReason: null,
        lastSyncedAt: null,
        lastHealthyAt: null,
        accountEmail: "e2e@example.com",
        connectionState: "HEALTHY",
        canSuggestContacts: false,
      },
    ],
  };
  const microsoftConnect = Boolean(options.microsoftConnect || hasMicrosoft);
  const hiddenEventIds = new Set<string>();

  await page.addInitScript(() => {
    (window as CompassE2EWindow).__COMPASS_E2E_TEST__ = true;
    window.alert = () => undefined;
    window.confirm = () => true;
    window.prompt = () => null;
    localStorage.setItem(
      "compass.auth",
      JSON.stringify({
        hasAuthenticated: true,
        lastKnownEmail: "e2e@example.com",
        shouldPromptSignUpAfterAnonymousCalendarChange: false,
      }),
    );
  });

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const { pathname } = url;
    const method = request.method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: { "cache-control": "no-store" },
        body: JSON.stringify(body),
      });

    if (pathname.endsWith("/api/user/profile")) {
      // The calendar list header shows the profile email; the catch-all `{}`
      // below would leave it null and render the anonymous header instead.
      return json({
        userId: "e2e-user",
        email: "e2e@example.com",
        firstName: "E2E",
        lastName: "User",
        name: "E2E User",
        locale: "en",
        picture: "",
      });
    }
    if (pathname.endsWith("/api/user/metadata")) {
      return json(metadata);
    }
    if (pathname.endsWith("/api/user/hidden-events") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "cache-control": "no-store" },
        body: JSON.stringify({ hiddenEventIds: [...hiddenEventIds] }),
      });
    }
    if (pathname.endsWith("/api/user/hidden-events") && method === "PUT") {
      const body = request.postDataJSON() as {
        eventId?: unknown;
        hidden?: unknown;
      };
      if (typeof body.eventId === "string") {
        if (body.hidden === true) {
          hiddenEventIds.add(body.eventId);
        } else if (body.hidden === false) {
          hiddenEventIds.delete(body.eventId);
        }
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "cache-control": "no-store" },
        body: JSON.stringify({ hiddenEventIds: [...hiddenEventIds] }),
      });
    }
    if (pathname.endsWith("/api/config")) {
      return json({
        version: E2E_APP_CONFIG_VERSION,
        providers: {
          google: { signIn: true, connect: true },
          microsoft: { signIn: false, connect: microsoftConnect },
          apple: { signIn: false, connect: false },
        },
      });
    }
    if (pathname.endsWith("/api/calendars/availability")) {
      return json({ busyPeriods: [] });
    }
    if (pathname.endsWith("/api/calendars") && method === "GET") {
      return json({ calendars: buildCalendars(extraCalendars) });
    }
    if (pathname.endsWith("/api/event") && method === "GET") {
      return json({ events });
    }
    if (pathname.startsWith("/api/event") && method !== "GET") {
      harness.mutationRequests.push({ method, pathname });
      return json({});
    }

    return json({});
  });

  await page.goto("/week", { waitUntil: "domcontentloaded" });
  await waitForCalendarExperienceReady(page);

  return harness;
}

test("Shift+digit shows only one calendar and the same key restores the rest", async ({
  page,
}) => {
  await setupCalendarExperiencePage(page);
  await ensureSidebarOpen(page);
  const sidebar = page.locator("#sidebar");
  const grid = page.locator("#mainGrid");

  const toggleB = sidebar.getByRole("button", {
    name: new RegExp(`^(Show|Hide) ${CALENDAR_B_NAME} calendar$`),
  });
  await toggleB.focus();
  const digit = (
    await sidebar
      .getByRole("button", { name: `Show only ${CALENDAR_B_NAME} calendar` })
      .getAttribute("aria-keyshortcuts")
  )?.replace("Shift+", "");
  expect(digit).toBeTruthy();

  await page.keyboard.press(`Shift+Digit${digit}`);
  await expect(grid.getByRole("button", { name: EVENT_A_TITLE })).toHaveCount(
    0,
  );
  await expect(grid.getByRole("button", { name: EVENT_B_TITLE })).toBeVisible();
  await expect(
    sidebar.getByRole("button", { name: "Show all calendars" }),
  ).toBeVisible();

  await page.keyboard.press(`Shift+Digit${digit}`);
  await expect(grid.getByRole("button", { name: EVENT_A_TITLE })).toBeVisible();
  await expect(grid.getByRole("button", { name: EVENT_B_TITLE })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("compass.calendars.hidden-ids")),
    )
    .toBeNull();
});

test("holding Shift shows Only keys, and Shift+digit never creates an event", async ({
  page,
}) => {
  await setupCalendarExperiencePage(page);
  await ensureSidebarOpen(page);
  const sidebar = page.locator("#sidebar");
  const grid = page.locator("#mainGrid");
  const onlyB = sidebar.getByRole("button", {
    name: `Show only ${CALENDAR_B_NAME} calendar`,
  });
  const digit = (await onlyB.getAttribute("aria-keyshortcuts"))?.replace(
    "Shift+",
    "",
  );
  expect(digit).toBeTruthy();

  // Focus and pointer stay away from the sidebar: the keys are global.
  await page.keyboard.down("Shift");
  await expect(onlyB).toBeVisible();
  await expect(onlyB).toHaveText(`Only${digit}`);
  await page.keyboard.press(`Digit${digit}`);
  await page.keyboard.up("Shift");

  await expect(grid.getByRole("button", { name: EVENT_A_TITLE })).toHaveCount(
    0,
  );
  await expect(grid.getByRole("button", { name: EVENT_B_TITLE })).toBeVisible();
  // Typed-time creation would open a draft form after its commit delay.
  await page.waitForTimeout(1000);
  await expect(page.getByRole("form")).toHaveCount(0);

  await page.keyboard.press(`Shift+Digit${digit}`);
  await expect(grid.getByRole("button", { name: EVENT_A_TITLE })).toBeVisible();
});

test("sidebar lists calendars, toggles visibility in localStorage, and shows card identity", async ({
  page,
}) => {
  await setupCalendarExperiencePage(page);
  await ensureSidebarOpen(page);
  const sidebar = page.locator("#sidebar");
  const grid = page.locator("#mainGrid");

  // One connected Google account: its section heading is the account email.
  // The primary row reads "primary" only when the calendar name equals that
  // email; otherwise the real calendar name is shown under the heading.
  const googleSection = sidebar.getByRole("region", {
    name: `Calendars for ${GOOGLE_ACCOUNT_EMAIL} (Google)`,
  });
  await expect(
    googleSection.getByRole("heading", { name: GOOGLE_ACCOUNT_EMAIL }),
  ).toBeVisible();
  await expect(googleSection.getByText("primary", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    googleSection.getByText(CALENDAR_A_NAME, { exact: true }),
  ).toBeVisible();
  await expect(
    googleSection.getByText(CALENDAR_B_NAME, { exact: true }),
  ).toBeVisible();
  await expect(
    googleSection.getByText(LOCAL_CALENDAR_NAME, { exact: true }),
  ).toBeVisible();

  // Identity: both cards' accessible names include their calendar's name.
  await expect(
    grid.getByRole("button", {
      name: new RegExp(`${EVENT_A_TITLE}.*${CALENDAR_A_NAME} calendar`),
    }),
  ).toBeVisible();
  await expect(
    grid.getByRole("button", {
      name: new RegExp(`${EVENT_B_TITLE}.*${CALENDAR_B_NAME} calendar`),
    }),
  ).toBeVisible();

  const toggleB = sidebar.getByRole("button", {
    name: new RegExp(`^(Show|Hide) ${CALENDAR_B_NAME} calendar$`),
  });

  await toggleB.focus();
  await page.keyboard.press("Enter");
  await expect(toggleB).toHaveAttribute("aria-pressed", "false");
  await expect(grid.getByRole("button", { name: EVENT_B_TITLE })).toHaveCount(
    0,
  );
  await expect(grid.getByRole("button", { name: EVENT_A_TITLE })).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem("compass.calendars.hidden-ids");
        return raw ? (JSON.parse(raw) as string[]) : [];
      }),
    )
    .toEqual([CALENDAR_B_ID]);

  await toggleB.focus();
  await page.keyboard.press("Enter");
  await expect(toggleB).toHaveAttribute("aria-pressed", "true");
  await expect(grid.getByRole("button", { name: EVENT_B_TITLE })).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("compass.calendars.hidden-ids")),
    )
    .toBeNull();
});

test("day view separates visible calendars into distinct columns", async ({
  page,
}) => {
  await setupCalendarExperiencePage(page);

  const grid = page.locator("#mainGrid");
  await expect(
    grid.getByRole("button", { name: EVENT_A_TITLE }).last(),
  ).toBeVisible();
  await expect(
    grid.getByRole("button", { name: EVENT_B_TITLE }).last(),
  ).toBeVisible();

  await page.keyboard.press("d");
  await page.waitForURL((url) => url.pathname.startsWith("/day"), {
    waitUntil: "domcontentloaded",
    timeout: 10000,
  });

  const dayAgenda = page.getByRole("region", { name: "Calendar agenda" });
  const calendarHeaders = dayAgenda.getByRole("region", {
    name: "Calendars",
  });
  // Column cells (exact aria-label), not the inner "Focus … column" button.
  const primaryHeader = calendarHeaders.getByLabel(CALENDAR_A_NAME, {
    exact: true,
  });
  const readerHeader = calendarHeaders.getByLabel(CALENDAR_B_NAME, {
    exact: true,
  });
  const primaryEvent = dayAgenda.getByRole("button", {
    name: new RegExp(`${EVENT_A_TITLE}.*${CALENDAR_A_NAME} calendar`),
  });
  const readerEvent = dayAgenda.getByRole("button", {
    name: new RegExp(`${EVENT_B_TITLE}.*${CALENDAR_B_NAME} calendar`),
  });

  await expect(primaryHeader).toBeVisible();
  await expect(readerHeader).toBeVisible();
  const themeTextColor = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--text)";
    document.documentElement.appendChild(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  await expect(primaryHeader).toHaveCSS("color", themeTextColor);
  await expect(readerHeader).toHaveCSS("color", themeTextColor);
  await expect(primaryEvent).toBeVisible();
  await expect(readerEvent).toBeVisible();

  const [primaryHeaderBox, readerHeaderBox, primaryEventBox, readerEventBox] =
    await Promise.all([
      primaryHeader.boundingBox(),
      readerHeader.boundingBox(),
      primaryEvent.boundingBox(),
      readerEvent.boundingBox(),
    ]);

  expect(primaryHeaderBox).not.toBeNull();
  expect(readerHeaderBox).not.toBeNull();
  expect(primaryEventBox).not.toBeNull();
  expect(readerEventBox).not.toBeNull();
  expect(readerHeaderBox!.x).toBeGreaterThan(primaryHeaderBox!.x);
  expect(readerEventBox!.x).toBeGreaterThan(primaryEventBox!.x);
  expect(primaryEventBox!.width).toBeLessThanOrEqual(primaryHeaderBox!.width);
  expect(readerEventBox!.width).toBeLessThanOrEqual(readerHeaderBox!.width);

  const lastCalendarHeaderBorderRight = await readerHeader.evaluate(
    (element) => getComputedStyle(element).borderRightWidth,
  );
  const timedGrid = dayAgenda.getByRole("region", {
    name: "Timed events grid",
  });
  const lastTimedColumn = timedGrid.getByRole("columnheader", {
    name: new RegExp(CALENDAR_B_NAME),
  });
  const lastTimedColumnBorderRight = await lastTimedColumn.evaluate(
    (element) => getComputedStyle(element).borderRightWidth,
  );
  expect(lastCalendarHeaderBorderRight).toBe("0px");
  expect(lastTimedColumnBorderRight).toBe("0px");
  expect(lastCalendarHeaderBorderRight).toBe(lastTimedColumnBorderRight);
});

/** Matches web `SIDEBAR_MIN_WIDTH` in sidebar-width.constants.ts */
const SIDEBAR_MIN_WIDTH_PX = 240;

async function readCalendarSelectDropdownLayout(page: Page) {
  return page.evaluate(() => {
    const panel = document.getElementById("sidebar");
    const listboxEl = document.getElementById("calendar-select-dropdown");
    if (!panel || !listboxEl) return null;
    const panelRect = panel.getBoundingClientRect();
    const listboxRect = listboxEl.getBoundingClientRect();
    const accountSpans = Array.from(
      listboxEl.querySelectorAll<HTMLElement>("span[translate='no']"),
    );
    return {
      listboxFits: listboxRect.right <= panelRect.right + 1,
      visibleAccountEmails: accountSpans
        .filter((span) => {
          const style = window.getComputedStyle(span);
          return style.display !== "none" && style.visibility !== "hidden";
        })
        .map((span) => span.textContent ?? ""),
    };
  });
}

async function setupMultiAccountWritableCalendars(
  page: Page,
  sidebarWidth: number,
) {
  await page.addInitScript((width) => {
    localStorage.setItem("compass.sidebar.width", String(width));
  }, sidebarWidth);
  await setupCalendarExperiencePage(page, [], {
    extraCalendars: [microsoftCalendar()],
    metadata: {
      connections: [
        {
          id: "e2e-conn",
          provider: "google",
          state: "healthy",
          stateReason: null,
          lastSyncedAt: null,
          lastHealthyAt: null,
          accountEmail: GOOGLE_ACCOUNT_EMAIL,
          connectionState: "HEALTHY",
          canSuggestContacts: false,
        },
        microsoftConnectionSummary(),
      ],
    },
  });
  await expect(
    page.locator("#sidebar").getByText(CALENDAR_MS_NAME).first(),
  ).toBeVisible({
    timeout: 10_000,
  });
}

test("calendar select dropdown fits a minimum-width sidebar and hides account emails", async ({
  page,
}) => {
  await setupMultiAccountWritableCalendars(page, SIDEBAR_MIN_WIDTH_PX);
  await openTimedEventFormWithKeyboard(page);
  await waitForEventFormCalendarSelectReady(page);

  const form = page.getByRole("form");
  const trigger = form.getByRole("combobox", { name: /^Calendar:/ });
  await trigger.click();
  const listbox = page.getByRole("listbox", { name: "Calendar" });
  await expect(listbox).toBeVisible();
  await expect.poll(() => listbox.getByRole("option").count()).toBe(2);

  const layout = await readCalendarSelectDropdownLayout(page);
  expect(layout).not.toBeNull();
  expect(layout?.listboxFits).toBe(true);
  expect(layout?.visibleAccountEmails).toEqual([]);
});

test("calendar select shows account emails when the sidebar is wide enough", async ({
  page,
}) => {
  await setupMultiAccountWritableCalendars(page, 380);
  await openTimedEventFormWithKeyboard(page);
  await waitForEventFormCalendarSelectReady(page);

  const form = page.getByRole("form");
  const trigger = form.getByRole("combobox", { name: /^Calendar:/ });
  await trigger.click();
  const listbox = page.getByRole("listbox", { name: "Calendar" });
  await expect(listbox).toBeVisible();
  await expect.poll(() => listbox.getByRole("option").count()).toBe(2);

  const layout = await readCalendarSelectDropdownLayout(page);
  expect(layout).not.toBeNull();
  expect(layout?.listboxFits).toBe(true);
  await expect
    .poll(async () => {
      const next = await readCalendarSelectDropdownLayout(page);
      return next?.visibleAccountEmails ?? [];
    })
    .toEqual(
      expect.arrayContaining([GOOGLE_ACCOUNT_EMAIL, MICROSOFT_ACCOUNT_EMAIL]),
    );
});

test("a new event form offers only writable calendars", async ({ page }) => {
  await setupCalendarExperiencePage(page, []);

  await openTimedEventFormWithKeyboard(page);
  const form = page.getByRole("form");
  // CalendarSelect's trigger is a <button aria-haspopup="listbox"
  // aria-expanded>; Chromium computes that combination as role "combobox".
  const trigger = form.getByRole("combobox", {
    name: `Calendar: ${CALENDAR_A_NAME} (primary)`,
  });
  await expect(trigger).toBeVisible();

  await trigger.focus();
  await page.keyboard.press("Enter");
  // Scoped by name: the sidebar's always-visible month picker is also a
  // role="listbox" (of day options), and the two would otherwise collide.
  const listbox = page.getByRole("listbox", { name: "Calendar" });
  // Metadata seeds a healthy Google connection, so getWritableCalendars drops
  // the local calendar (LCV3). Only the owner Google calendar is writable;
  // the reader calendar must not appear as a create target.
  await expect(listbox.getByRole("option")).toHaveCount(1);
  await expect(
    listbox.getByRole("option", { name: `${CALENDAR_A_NAME} (primary)` }),
  ).toBeVisible();
  await expect(
    listbox.getByRole("option", { name: LOCAL_CALENDAR_NAME, exact: true }),
  ).toHaveCount(0);
  await expect(
    listbox.getByRole("option", { name: CALENDAR_B_NAME }),
  ).toHaveCount(0);

  // Deliberately NOT exercised here: committing a selection with
  // ArrowDown+Enter. That flow was intermittently flaky under Playwright's
  // faster-than-human key cadence (~40% across repeated isolated runs, even
  // after hardening the component against a real trigger-Enter race and
  // waiting for the roving tabindex to move) and was deleted rather than
  // left flaky. Keyboard navigation + Enter/Space selection are covered
  // deterministically in CalendarSelect.test.tsx.
});

test("a read-only event blocks a drag attempt", async ({ page }) => {
  const harness = await setupCalendarExperiencePage(page);
  const card = page
    .locator("#mainGrid")
    .getByRole("button", { name: EVENT_B_TITLE })
    .last();

  await card.scrollIntoViewIfNeeded();

  // isEventReadOnly (useCalendarLookup.ts) fails OPEN as writable until the
  // authenticated calendars query resolves, so the card can briefly register
  // for drag/resize right after setupCalendarExperiencePage returns (its
  // own wait only confirms the sidebar reflects the refetch, not this
  // card's next render). Id attrs now stamp even for read-only cards; wait
  // for the calendar-name accessible suffix instead - that only appears
  // once the multi-calendar lookup that drives isReadOnly has settled.
  await expect(card).toHaveAttribute(
    "data-week-interaction-event-id",
    EVENT_B_ID,
  );
  await expect(card).toHaveAccessibleName(
    new RegExp(`${EVENT_B_TITLE}.*${CALENDAR_B_NAME} calendar`),
  );

  // A read-only event is not a mutable nudge target, so Shift+Arrow on the
  // focused card never becomes a real move - no mutation fires and the card
  // stays exactly where it was.
  await card.focus();
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Shift+ArrowRight");
  await expect
    .poll(() => harness.mutationRequests.length, { timeout: 3_000 })
    .toBe(0);

  expect(harness.mutationRequests).toHaveLength(0);
  await expect(card).toBeVisible();
});

test("a read-only event opens as a read-only form", async ({ page }) => {
  const harness = await setupCalendarExperiencePage(page);
  const card = page
    .locator("#mainGrid")
    .getByRole("button", { name: EVENT_B_TITLE })
    .last();

  // Opens via the context menu's View action, driven by the keyboard: .
  // opens the menu on the focused card, and Enter runs the seeded item.
  await card.focus();
  await page.keyboard.press(".");
  const viewItem = page
    .getByRole("menu")
    .getByRole("menuitem", { name: "View" });
  await viewItem.focus();
  await page.keyboard.press("Enter");

  const form = page.getByRole("form");
  const titleInput = form.getByPlaceholder("Title");
  await expect(titleInput).toHaveValue(EVENT_B_TITLE);
  await expect(titleInput).toBeDisabled();
  await expect(form.getByRole("button", { name: "Save" })).toHaveCount(0);
  await expect(form.getByRole("note")).toContainText("Read-only");
  await expect(form.getByText(`Calendar: ${CALENDAR_B_NAME}`)).toBeVisible();

  expect(harness.mutationRequests).toHaveLength(0);
});

test("a read-only event's context menu offers view, duplicate, and hide but not delete", async ({
  page,
}) => {
  await setupCalendarExperiencePage(page);
  const card = page
    .locator("#mainGrid")
    .getByRole("button", { name: EVENT_B_TITLE })
    .last();

  await card.focus();
  await page.keyboard.press(".");

  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "View" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Duplicate" })).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "Hide", exact: true }),
  ).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
});

test("a read-only event can be hidden from the menu, shown with x, and stays hidden after reload", async ({
  page,
}) => {
  await setupCalendarExperiencePage(page);
  const card = page
    .locator("#mainGrid")
    .getByRole("button", { name: EVENT_B_TITLE })
    .last();

  await card.focus();
  const firstHidePut = waitForHiddenEventPut(page, EVENT_B_ID, true);
  await hideFocusedEventViaMenu(page);
  await firstHidePut;
  await expect(
    page.locator("#mainGrid").getByRole("button", {
      name: new RegExp(`Timed event: ${EVENT_B_TITLE}`),
    }),
  ).toHaveCount(1);
  const hiddenCard = await expectEventCardWidth(page, EVENT_B_TITLE, true);

  await hiddenCard.focus();
  const unhidePut = waitForHiddenEventPut(page, EVENT_B_ID, false);
  await pressBareLetterOnFocusedCard(page, "x");
  await unhidePut;
  await expectEventCardWidth(page, EVENT_B_TITLE, false);

  const shownCard = gridEventCard(page, EVENT_B_TITLE, false);
  await shownCard.focus();
  const hidePut = waitForHiddenEventPut(page, EVENT_B_ID, true);
  await hideFocusedEventViaMenu(page);
  await hidePut;
  await expect(
    page.locator("#mainGrid").getByRole("button", {
      name: new RegExp(`Timed event: ${EVENT_B_TITLE}`),
    }),
  ).toHaveCount(1);
  await expectEventCardWidth(page, EVENT_B_TITLE, true);

  await page.reload({ waitUntil: "domcontentloaded" });
  await waitForCalendarExperienceReady(page);
  await expectEventCardWidth(page, EVENT_B_TITLE, true);
});

async function setupBirthdayExperiencePage(page: Page) {
  const birthdayYmd = dayjs().tz(TIME_ZONE).format("YYYY-MM-DD");
  const occurrenceId = composeOccurrenceId({
    eventId: BIRTHDAY_SERIES_ID,
    recurrenceId: `${birthdayYmd}T00:00:00.000Z`,
  });
  const events: FixtureEvent[] = [
    buildEvent(EVENT_A_ID, CALENDAR_A_ID, EVENT_A_TITLE, 9),
    buildEvent(EVENT_B_ID, CALENDAR_B_ID, EVENT_B_TITLE, 13),
    buildAllDayEvent(
      occurrenceId,
      CALENDAR_B_ID,
      BIRTHDAY_TITLE,
      birthdayYmd,
      "birthday-lara@google.com",
      { kind: "occurrence", seriesId: BIRTHDAY_SERIES_ID },
    ),
  ];
  await setupCalendarExperiencePage(page, events);
  const card = allDayEventCard(page, BIRTHDAY_TITLE, false);
  await expect(card).toBeVisible();
  await expect(card).toHaveAccessibleName(
    new RegExp(`All-day event: ${BIRTHDAY_TITLE}.*${CALENDAR_B_NAME}`, "i"),
  );
  return card;
}

test("clicking a recurring read-only all-day event opens its details", async ({
  page,
}) => {
  const card = await setupBirthdayExperiencePage(page);

  await card.click();
  const form = page.getByRole("form");
  const title = form.getByPlaceholder("Title");
  await expect(title).toHaveValue(BIRTHDAY_TITLE);
  await expect(title).toBeDisabled();
  await expect(form.getByRole("button", { name: "Save" })).toHaveCount(0);
});

test("x hides a recurring all-day event after keyboard focus", async ({
  page,
}) => {
  await setupBirthdayExperiencePage(page);
  await focusAllDayBirthdayWithKeyboard(page);
  await pressBareLetterOnFocusedCard(page, "x");
  await expectAllDayEventHidden(page, BIRTHDAY_TITLE);
});

test("x hides a recurring all-day event after the context menu closes", async ({
  page,
}) => {
  const card = await setupBirthdayExperiencePage(page);
  await card.focus();
  await page.keyboard.press(".");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await card.focus();
  await pressBareLetterOnFocusedCard(page, "x");
  await expectAllDayEventHidden(page, BIRTHDAY_TITLE);
});

test("a writable event can be hidden from the menu and shown with x", async ({
  page,
}) => {
  await setupCalendarExperiencePage(page);
  const card = page
    .locator("#mainGrid")
    .getByRole("button", { name: EVENT_A_TITLE })
    .last();

  await card.focus();
  await hideFocusedEventViaMenu(page);
  await expect(
    page.locator("#mainGrid").getByRole("button", {
      name: new RegExp(`Timed event: ${EVENT_A_TITLE}`),
    }),
  ).toHaveCount(1);
  const hiddenCard = await expectEventCardWidth(page, EVENT_A_TITLE, true);

  await hiddenCard.focus();
  await pressBareLetterOnFocusedCard(page, "x");
  await expectEventCardWidth(page, EVENT_A_TITLE, false);
});

test("sidebar lists a Microsoft calendar under its account heading", async ({
  page,
}) => {
  const summary = microsoftConnectionSummary();
  await setupCalendarExperiencePage(page, DEFAULT_EVENTS, {
    extraCalendars: [microsoftCalendar()],
    metadata: {
      connections: [summary],
    },
  });
  await ensureSidebarOpen(page);

  const microsoftSection = page.getByRole("region", {
    name: `Calendars for ${MICROSOFT_ACCOUNT_EMAIL}`,
  });
  await expect(
    microsoftSection.getByRole("heading", { name: MICROSOFT_ACCOUNT_EMAIL }),
  ).toBeVisible();
  await expect(
    microsoftSection.getByText("primary", { exact: true }),
  ).toHaveCount(0);
  await expect(
    microsoftSection.getByText(CALENDAR_MS_NAME, { exact: true }),
  ).toBeVisible();
  await expect(
    microsoftSection.getByRole("button", {
      name: new RegExp(`^(Show|Hide) ${CALENDAR_MS_NAME} calendar$`),
    }),
  ).toBeVisible();
});

const DAY_COLUMN_STRESS_NAMES = [
  "miscellaneous",
  "anniversaries",
  "switchback",
  "holidays-de",
  "journey-mens-group",
  "bujo-u-deutsch",
  "holidays-ch",
  "Holidays in United States",
  "tyler@tylerdane.com",
  "tyler@keepsoftwaresimple.com",
  "Calendar",
  "Compass",
] as const;

function stressTestDayCalendars(): FixtureCalendar[] {
  return DAY_COLUMN_STRESS_NAMES.map((name, index) =>
    calendar({
      id: `f${String(index).padStart(23, "0")}`,
      name,
      timeZone: TIME_ZONE,
      backgroundColor: "#4285f4",
      provider: "google",
      access: "owner",
      isPrimary: index === 0,
      isVisible: true,
      accountEmail: GOOGLE_ACCOUNT_EMAIL,
    }),
  );
}

function stressTestDayEvents(calendars: FixtureCalendar[]): FixtureEvent[] {
  return calendars.map((entry, index) =>
    buildEvent(
      objectId(String(index + 50)),
      entry.id,
      entry.name,
      9 + (index % 6),
    ),
  );
}

test("day view keeps calendar column labels clipped with many visible columns", async ({
  page,
}) => {
  // Fixture timed events use "today" in America/Denver while Playwright sets
  // timezoneId UTC. Between 00:00 and 06:59 UTC those calendar days differ,
  // so "d" → loadTodayData() can open the wrong day and day view falls back to
  // one column (dayCalendarColumns.util.test.ts).
  await page.addInitScript((timeZone: string) => {
    localStorage.setItem("compass.timezone.default", timeZone);
  }, TIME_ZONE);
  const stressCalendars = stressTestDayCalendars();
  const stressDay = dayjs().tz(TIME_ZONE).format("YYYY-MM-DD");
  await setupCalendarExperiencePage(
    page,
    stressTestDayEvents(stressCalendars),
    {
      extraCalendars: stressCalendars,
    },
  );

  await page.goto(`/day/${stressDay}`, { waitUntil: "domcontentloaded" });
  await waitForCalendarExperienceReady(page);

  const dayAgenda = page.getByRole("region", { name: "Calendar agenda" });
  const calendarHeaders = dayAgenda.getByRole("region", { name: "Calendars" });
  const columnGroups = calendarHeaders.getByRole("group");
  await expect(columnGroups).toHaveCount(DAY_COLUMN_STRESS_NAMES.length);

  const clipping = await page.evaluate(() => {
    const groups = Array.from(
      document.querySelectorAll(
        '[aria-label="Calendar agenda"] [aria-label="Calendars"] [role="group"]',
      ),
    ) as HTMLElement[];
    return groups.map((group) => ({
      label: group.getAttribute("aria-label") ?? "",
      fits: group.scrollWidth <= group.clientWidth + 1,
    }));
  });

  for (const column of clipping) {
    expect(column.fits).toBe(true);
  }

  await expect(
    calendarHeaders.getByRole("group", {
      name: "tyler@tylerdane.com",
      exact: true,
    }),
  ).toContainText("tylerdane");
  await expect(
    calendarHeaders.getByRole("group", {
      name: "tyler@keepsoftwaresimple.com",
      exact: true,
    }),
  ).toContainText("keepsoftwaresimple");
});

const HOLIDAY_GOOGLE_ID = objectId("5");
const HOLIDAY_MS_ID = objectId("6");
const HOLIDAY_GOOGLE_EVENT_ID = objectId("e");
const HOLIDAY_MS_EVENT_ID = objectId("f");

function googleHolidayCalendar(): FixtureCalendar {
  return calendar({
    id: HOLIDAY_GOOGLE_ID,
    name: "Holidays in United States",
    timeZone: TIME_ZONE,
    backgroundColor: "#42d692",
    provider: "google",
    access: "reader",
    isPrimary: false,
    isVisible: true,
    accountEmail: GOOGLE_ACCOUNT_EMAIL,
  });
}

function microsoftHolidayCalendar(): FixtureCalendar {
  return calendar({
    id: HOLIDAY_MS_ID,
    name: "United States Holidays",
    timeZone: TIME_ZONE,
    backgroundColor: "#0078D4",
    provider: "microsoft",
    access: "reader",
    isPrimary: false,
    isVisible: true,
    accountEmail: MICROSOFT_ACCOUNT_EMAIL,
  });
}

test("artifact: calendar select dropdown at minimum sidebar width", {
  tag: "@artifact",
}, async ({ page }) => {
  await setupMultiAccountWritableCalendars(page, SIDEBAR_MIN_WIDTH_PX);
  await openTimedEventFormWithKeyboard(page);
  await waitForEventFormCalendarSelectReady(page);
  const form = page.getByRole("form");
  await form.getByRole("combobox", { name: /^Calendar:/ }).click();
  await expect(page.getByRole("listbox", { name: "Calendar" })).toBeVisible();
  await page.screenshot({
    path: "/opt/cursor/artifacts/calendar-select-dropdown-narrow.png",
    fullPage: false,
  });
});

test("artifact: calendar select dropdown at wide sidebar width", {
  tag: "@artifact",
}, async ({ page }) => {
  await setupMultiAccountWritableCalendars(page, 380);
  await openTimedEventFormWithKeyboard(page);
  await waitForEventFormCalendarSelectReady(page);
  const form = page.getByRole("form");
  await form.getByRole("combobox", { name: /^Calendar:/ }).click();
  await expect(page.getByRole("listbox", { name: "Calendar" })).toBeVisible();
  await page.screenshot({
    path: "/opt/cursor/artifacts/calendar-select-dropdown-wide.png",
    fullPage: false,
  });
});

test("artifact: recurring all-day x hide screenshots at 1280px", {
  tag: "@artifact",
}, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await setupBirthdayExperiencePage(page);
  await focusAllDayBirthdayWithKeyboard(page);
  await page.locator("#allDayRow").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "/opt/cursor/artifacts/x-hide-before-1280.png",
    fullPage: false,
  });
  await pressBareLetterOnFocusedCard(page, "x");
  await expectAllDayEventHidden(page, BIRTHDAY_TITLE);
  await page.screenshot({
    path: "/opt/cursor/artifacts/x-hide-after-1280.png",
    fullPage: false,
  });
});

test("artifact: recurring all-day x hide screenshots at 360px", {
  tag: "@artifact",
}, async ({ page }) => {
  const card = await setupBirthdayExperiencePage(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await card.click();
  await page.locator("#allDayRow").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "/opt/cursor/artifacts/x-hide-before-360.png",
    fullPage: false,
  });
  await pressBareLetterOnFocusedCard(page, "x");
  await expectAllDayEventHidden(page, BIRTHDAY_TITLE);
  await page.screenshot({
    path: "/opt/cursor/artifacts/x-hide-after-360.png",
    fullPage: false,
  });
});

test("week all-day row dedupes the same holiday across connected holiday calendars", async ({
  page,
}) => {
  const holidayYmd = dayjs().tz(TIME_ZONE).format("YYYY-MM-DD");

  const holidayEvents: FixtureEvent[] = [
    buildAllDayEvent(
      HOLIDAY_GOOGLE_EVENT_ID,
      HOLIDAY_GOOGLE_ID,
      "Christmas Day",
      holidayYmd,
      "google-christmas@google.com",
    ),
    buildAllDayEvent(
      HOLIDAY_MS_EVENT_ID,
      HOLIDAY_MS_ID,
      "Christmas Day",
      holidayYmd,
      "outlook-christmas@outlook.com",
    ),
  ];

  await setupCalendarExperiencePage(page, holidayEvents, {
    extraCalendars: [googleHolidayCalendar(), microsoftHolidayCalendar()],
    metadata: {
      connections: [
        {
          id: "e2e-conn",
          provider: "google",
          state: "healthy",
          stateReason: null,
          lastSyncedAt: null,
          lastHealthyAt: null,
          accountEmail: GOOGLE_ACCOUNT_EMAIL,
          connectionState: "HEALTHY",
          canSuggestContacts: false,
        },
        microsoftConnectionSummary(),
      ],
    },
  });

  const christmasCards = page
    .locator("#allDayRow")
    .getByRole("button", { name: /all-day event: christmas day/i });
  await expect(christmasCards).toHaveCount(1);
});
