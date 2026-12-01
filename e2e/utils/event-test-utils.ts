import { expect, type Page } from "@playwright/test";

const LOCAL_DB_NAME = "compass-local";

/** Mid-morning UTC anchor for timed specs that type ambiguous clock times. */
export const DETERMINISTIC_E2E_CLOCK = new Date("2026-04-24T10:00:00.000Z");

/**
 * Evening UTC anchor for specs whose layout must not see a sample event in
 * progress. The demo seed builds its events from the real clock
 * (`generateDemoData`'s `referenceNow` defaults to `dayjs()`) at 09:00, 10:00,
 * 12:00, 14:00, 15:00 and 17:00 browser-local, and the browser is pinned to
 * UTC here, so an unpinned spec renders the Up Next banner for roughly five
 * hours a day and silently measures a different layout. 20:00 clears the last
 * sample event. {@link DETERMINISTIC_E2E_CLOCK} does not: 10:00 is itself the
 * start of one of those windows.
 */
export const DETERMINISTIC_E2E_CLOCK_NO_SAMPLE_EVENT = new Date(
  "2026-04-24T20:00:00.000Z",
);

/** Pin the browser clock before navigation so draft defaults and AM/PM inference stay stable. */
export const installDeterministicBrowserClock = async (page: Page) => {
  await page.clock.install({ time: DETERMINISTIC_E2E_CLOCK });
};

// LocalEventRecord (B13) nests the event under `.event`; title lives at
// `.event.content.title` (kind "details") and the schedule is a discriminated
// union ("timed"/"allDay" both use start/end) rather than flat
// startDate/endDate columns on the row.
export const getSavedEventsByTitle = (page: Page, title: string) =>
  page.evaluate(async (eventTitle) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("compass-local");

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });

    type LocalEventRecord = {
      event: {
        content: { kind: string; title?: string };
        schedule: { kind: "timed" | "allDay"; start: string; end: string };
      };
    };

    try {
      const records = await new Promise<LocalEventRecord[]>(
        (resolve, reject) => {
          const transaction = db.transaction("events", "readonly");
          const request = transaction.objectStore("events").getAll();

          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        },
      );

      return records
        .filter(
          (record) =>
            record.event.content.kind === "details" &&
            record.event.content.title === eventTitle,
        )
        .map(({ event }) => ({
          title: event.content.title,
          startDate: event.schedule.start,
          endDate: event.schedule.end,
        }));
    } finally {
      db.close();
    }
  }, title);

/** Rendered week day-label dates in column order, as local YYYY-MM-DD. */
export const getVisibleDayDates = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("#weekGridScroller [title]")]
      .filter((node): node is HTMLElement => node instanceof HTMLElement)
      .map((node) => node.title)
      // Day labels use the compact YYYYMMDD title format; skips e.g. the now line
      .filter((title) => /^\d{8}$/.test(title))
      .map(
        (title) =>
          `${title.slice(0, 4)}-${title.slice(4, 6)}-${title.slice(6, 8)}`,
      ),
  );

// Shared timeout for form operations - use a single reasonable timeout instead of short retries
const FORM_TIMEOUT =
  process.env.STAGING_JOURNEY_ENABLED === "1" ||
  process.env.PROD_JOURNEY_ENABLED === "1"
    ? 30_000
    : 10_000;

/**
 * Dispatch a keyboard shortcut on `document`. Playwright's Control+K is
 * swallowed by Chromium chrome; this matches the app's pressKey utility and
 * the `]` sidebar helper that already works in e2e.
 */
export const pressShortcut = async (
  page: Page,
  key: string,
  modifiers: {
    altKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
    shiftKey?: boolean;
  } = {},
) => {
  await page.evaluate(
    ({ shortcut, modifiers: nextModifiers }) => {
      const init = {
        key: shortcut,
        bubbles: true,
        cancelable: true,
        composed: true,
        ctrlKey: Boolean(nextModifiers.ctrlKey),
        metaKey: Boolean(nextModifiers.metaKey),
        altKey: Boolean(nextModifiers.altKey),
        shiftKey: Boolean(nextModifiers.shiftKey),
      };
      document.dispatchEvent(new KeyboardEvent("keydown", init));
      document.dispatchEvent(new KeyboardEvent("keyup", init));
    },
    { shortcut: key, modifiers },
  );
};

/** Mod+Enter save from a focused field (matches EventForm: commit picker, then save). */
export const pressModEnterOnFocusedElement = async (page: Page) => {
  await page.evaluate(() => {
    const isMac = navigator.platform.toLowerCase().includes("mac");
    const target = (document.activeElement ?? document) as Element;
    target
      .closest(".c-time-picker")
      ?.dispatchEvent(
        new Event("compass:commit-time-picker-draft", { bubbles: false }),
      );
    const init = {
      key: "Enter",
      bubbles: true,
      cancelable: true,
      composed: true,
      metaKey: isMac,
      ctrlKey: !isMac,
    };
    document.dispatchEvent(new KeyboardEvent("keydown", init));
  });
};

/** Escape on the focused element (matches keyboard users in combobox fields). */
export const pressEscapeOnFocusedElement = async (page: Page) => {
  await page.evaluate(() => {
    const target = document.activeElement ?? document;
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
  });
};

export const getEventFormTitleInput = (page: Page) =>
  page.getByRole("form").getByPlaceholder("Title");

/**
 * The header's date title doubles as the Day/Week switcher trigger, so it's
 * the sole button inside the page's one <h1> regardless of which view or
 * date it displays.
 */
export const getViewSwitcherButton = (page: Page) =>
  page.getByRole("heading", { level: 1 }).getByRole("button");

const ensureWeekView = async (page: Page) => {
  if (page.url().includes("/week")) {
    return;
  }

  await getViewSwitcherButton(page).waitFor({
    state: "visible",
    timeout: 5000,
  });
  await blurActiveElement(page);
  await page.keyboard.press("w");
  await page.waitForURL((url) => url.pathname.startsWith("/week"), {
    timeout: 10000,
  });
};

const blurActiveElement = async (page: Page) => {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
};

/**
 * Dispatch a key so browser chrome (Ctrl+K search) and Playwright's
 * synthesized focus path cannot swallow app shortcuts.
 */
export const dispatchDocumentKey = async (
  page: Page,
  key: string,
  modifiers: {
    altKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
    shiftKey?: boolean;
  } = {},
) => {
  await blurActiveElement(page);
  await page.locator("#mainGrid").focus();
  await pressShortcut(page, key, modifiers);
};

export const getPaletteSearch = (page: Page) =>
  page.getByLabel("Command palette search");

export const openCommandPaletteWithKeyboard = async (page: Page) => {
  await blurActiveElement(page);
  await page.locator("#mainGrid").focus();
  const search = getPaletteSearch(page);

  // Chromium steals Playwright's Control+K for browser search. Bare G also
  // opens the palette (nav-go-to-date) and is what capture-phase e2e can
  // actually deliver; try the Mod chord first, then G.
  const useMeta = await page.evaluate(
    () => /mac/i.test(navigator.platform) || /mac/i.test(navigator.userAgent),
  );
  await pressShortcut(
    page,
    "k",
    useMeta ? { metaKey: true } : { ctrlKey: true },
  );
  try {
    await expect(search).toBeVisible({ timeout: 1500 });
    return;
  } catch {
    await pressShortcut(page, "g");
  }
  await expect(search).toBeVisible({ timeout: FORM_TIMEOUT });
};

/** Returns a locator for the form's title input */
const getFormTitleInput = (page: Page) =>
  page.getByRole("form").getByPlaceholder("Title");

const waitForCalendarShell = async (page: Page) => {
  await getViewSwitcherButton(page).waitFor({
    state: "visible",
    timeout: 15000,
  });
};

const clearClientAuthState = async (page: Page) => {
  await page.evaluate(() => {
    localStorage.removeItem("compass.auth");
  });
};

export const createEventTitle = (prefix: string) =>
  `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const updateEventTitle = (prefix: string) =>
  `${prefix} Updated ${Date.now()}`;

/**
 * Dismiss the onboarding surfaces that would otherwise cover the grid, and
 * optionally pin the calendar zones, before the app boots. `storageState` in
 * `playwright.config.ts` only covers the welcome modal and first-event prompt;
 * specs that assert on grid chrome need the life-view intro and sidebar too.
 */
export const dismissOnboardingBeforeBoot = async (
  page: Page,
  options: { calendarTimeZone?: string; secondTimeZone?: string } = {},
) => {
  await page.addInitScript((zones) => {
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
    localStorage.setItem("compass.onboarding.first-event-done", "dismissed");
    localStorage.setItem("compass.onboarding.has-seen-life-view-intro", "true");
    localStorage.setItem("compass.view.sidebar-open", "false");
    if (zones.calendarTimeZone) {
      localStorage.setItem("compass.timezone.default", zones.calendarTimeZone);
    }
    if (zones.secondTimeZone) {
      localStorage.setItem(
        "compass.timezone.time-travel",
        zones.secondTimeZone,
      );
    }
  }, options);
};

/**
 * Make `Intl` report UTC however the device zone is emulated, for the specs
 * that cover a browser whose resolved zone cannot be trusted.
 */
export const forceIntlTimeZoneToUtc = async (page: Page) => {
  await page.addInitScript(() => {
    const original = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function (
      this: Intl.DateTimeFormat,
    ) {
      const options = original.call(this);
      return { ...options, timeZone: "UTC" };
    };
  });
};

export const waitForWeekEventsLoaded = async (page: Page) => {
  const loader = page.getByRole("status", { name: "Loading events" });
  if (await loader.count()) {
    await expect(loader).toBeHidden({ timeout: 120_000 });
  }
};

export const prepareCalendarPage = async (page: Page) => {
  await page.goto("/week", { waitUntil: "domcontentloaded" });
  await waitForCalendarShell(page);
  await clearClientAuthState(page);
  // The first boot seeds sample events in the background. Resetting before
  // that finishes lets the seed land after the reset (or rerun on reload).
  await page.waitForFunction(
    () =>
      localStorage.getItem("compass.migration.demo-data-seed-v2") ===
      "completed",
  );

  await resetLocalEventDb(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitForCalendarShell(page);

  await ensureWeekView(page);
  await page.locator("#mainGrid").waitFor({ state: "visible", timeout: 15000 });
  await waitForWeekEventsLoaded(page);
  await blurActiveElement(page);
  await page.locator("#mainGrid").focus();
};

/** Week prep with a pinned browser clock so event placement and hints do not depend on CI hour. */
export const prepareTimedCalendarPage = async (page: Page) => {
  await installDeterministicBrowserClock(page);
  await prepareCalendarPage(page);
};

export const resetLocalEventDb = async (page: Page) => {
  await page.evaluate(async (dbName) => {
    const clearStore = async (
      db: IDBDatabase,
      storeName: string,
    ): Promise<void> => {
      if (!db.objectStoreNames.contains(storeName)) {
        return;
      }

      await new Promise<void>((resolve) => {
        const transaction = db.transaction(storeName, "readwrite");
        const clearRequest = transaction.objectStore(storeName).clear();
        clearRequest.onerror = () => resolve();
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => resolve();
        transaction.onabort = () => resolve();
      });
    };

    await new Promise<void>((resolve) => {
      const deleteRequest = indexedDB.deleteDatabase(dbName);

      deleteRequest.onsuccess = () => resolve();
      deleteRequest.onerror = () => resolve();
      deleteRequest.onblocked = () => {
        // If the app still has an open connection, fall back to clearing stores
        // so tests still start from a clean state.
        const openRequest = indexedDB.open(dbName);
        openRequest.onerror = () => resolve();
        openRequest.onsuccess = async () => {
          const db = openRequest.result;
          await clearStore(db, "events");
          await clearStore(db, "tasks");
          db.close();
          resolve();
        };
      };
    });
  }, LOCAL_DB_NAME);
};

// The content pane transitions width over 200ms when the sidebar toggles
// (see WeekView.tsx's `transition-[width]` wrapper), so #mainGrid's column
// layout keeps changing for a beat after the sidebar becomes visible. Poll
// until its measured width stops moving so callers don't compute click/drag
// targets against a mid-transition column count.
const waitForMainGridWidthToSettle = async (page: Page) => {
  const mainGrid = page.locator("#mainGrid");
  let lastWidth: number | null = null;
  let stableSamples = 0;

  await expect
    .poll(
      async () => {
        const width = await mainGrid.evaluate(
          (el) => el.getBoundingClientRect().width,
        );
        if (width === lastWidth) {
          stableSamples += 1;
        } else {
          lastWidth = width;
          stableSamples = 0;
        }
        // ~200ms of unchanged width (4 × 50ms poll intervals).
        return stableSamples >= 4 ? width : null;
      },
      {
        timeout: 5_000,
        intervals: [50, 50, 50, 50, 50],
      },
    )
    .not.toBeNull();
};

export const ensureSidebarOpen = async (page: Page) => {
  const sidebar = page.locator("#sidebar");
  if (!(await sidebar.isVisible())) {
    await blurActiveElement(page);
    await page.locator("#mainGrid").focus();
    await pressShortcut(page, "]");
    await expect(sidebar).toBeVisible();
    await waitForMainGridWidthToSettle(page);
  }
};

export const getMainGridPoint = async (
  page: Page,
  { xRatio = 0.3, yRatio = 0.3 } = {},
) => {
  const mainGrid = page.locator("#mainGrid");
  await mainGrid.scrollIntoViewIfNeeded();
  const box = await mainGrid.boundingBox();

  if (!box) {
    throw new Error("Expected the week grid to be visible.");
  }

  return {
    x: box.x + box.width * xRatio,
    y: box.y + box.height * yRatio,
  };
};

/**
 * Waits for a painted timed column and returns a click point in the visible
 * timed grid. Column x comes from `#timedColumns th[data-grid-date]` (direct
 * children of `#timedColumns` can be the 1px now line or display:contents
 * table chrome with unreliable boxes). Y must use `#mainGrid`'s viewport box:
 * each th is `h-full` over the scrollable 24h layer, so a yRatio on the th
 * rect can land in the all-day row above the scrollport.
 */
export const getTimedColumnClickPoint = async (
  page: Page,
  { columnIndex = 0, yRatio = 0.45 } = {},
) => {
  const column = page
    .locator("#timedColumns th[data-grid-date]")
    .nth(columnIndex);
  await expect(column).toBeVisible({ timeout: 15000 });

  const mainGrid = page.locator("#mainGrid");
  await mainGrid.scrollIntoViewIfNeeded();

  await expect
    .poll(async () => (await column.boundingBox())?.width ?? 0)
    .toBeGreaterThan(8);

  const columnBox = await column.boundingBox();
  const gridBox = await mainGrid.boundingBox();
  if (!columnBox || !gridBox) {
    throw new Error(
      "Expected the timed column and main grid to have bounding boxes.",
    );
  }

  return {
    x: columnBox.x + columnBox.width / 2,
    y: gridBox.y + gridBox.height * yRatio,
  };
};

/**
 * Fills the event form title and submits via the Save control (role=button, name Save).
 * Keyboard shortcuts for submit (Enter / Mod+Enter) are not driven here: Playwright’s
 * synthesized keyboard events are unreliable in headless Chromium on Linux CI; the Save
 * button matches the accessible UI and stays stable. Shortcut submit is covered in
 * EventForm unit tests.
 */
export const fillTitleAndSaveEventForm = async (page: Page, title: string) => {
  const titleInput = getFormTitleInput(page);
  await expect(titleInput).toBeVisible({ timeout: FORM_TIMEOUT });
  await titleInput.fill(title);
  const saveButton = page.getByRole("form").getByRole("button", {
    name: "Save",
  });
  // Save often sits in floating form UI that can re-render while Playwright is
  // performing pointer actionability checks. Dispatch a DOM click so React
  // handlers run against the currently mounted control.
  await saveButton.evaluate((el) => {
    (el as HTMLElement).click();
  });
  await titleInput.waitFor({ state: "hidden", timeout: FORM_TIMEOUT });
};

/** Dismisses the awaiting-checkout explore banner so it does not steal focus. */
export const dismissExploreTrialBannerIfOpen = async (page: Page) => {
  const exploreBanner = page.getByRole("status").filter({
    hasText: /Start your .* free trial to plan your week/i,
  });
  if (!(await exploreBanner.isVisible().catch(() => false))) {
    return;
  }
  await exploreBanner.getByRole("button", { name: "Dismiss" }).click();
  await expect(exploreBanner).toHaveCount(0);
};

/** Dismisses the post-signup calendar connect overlay when it blocks the grid. */
export const dismissBringYourEventsPromptIfOpen = async (page: Page) => {
  const skipForNow = page.getByRole("button", { name: "Skip for now" });
  const connectDialog = page.getByRole("dialog", {
    name: "Bring your events",
  });
  try {
    await skipForNow.click({ timeout: 45_000 });
    await expect(connectDialog).toBeHidden({ timeout: 20_000 });
  } catch {
    if (await connectDialog.isVisible().catch(() => false)) {
      throw new Error(
        "Bring your events connect prompt is still open; keyboard shortcuts are blocked.",
      );
    }
  }
};

/**
 * Server-backed signed-in views ignore create (C) until the calendars query
 * settles and a default target calendar exists. Wait for that before seeding
 * drafts in billing and auth e2e flows.
 */
export const waitForWritableCalendarsReady = async (page: Page) => {
  await page
    .waitForResponse(
      (response) => response.url().includes("/api/calendars") && response.ok(),
      { timeout: FORM_TIMEOUT },
    )
    .catch(() => undefined);
  await page
    .getByRole("button", { name: /^(Show|Hide) primary calendar$/ })
    .first()
    .waitFor({ state: "visible", timeout: FORM_TIMEOUT })
    .catch(() => undefined);
};

/** Opens a timed draft via the `c` shortcut (KEYMAP.createEvent). */
export const openTimedEventFormWithKeyboard = async (page: Page) => {
  const titleInput = getFormTitleInput(page);

  if (await titleInput.isVisible().catch(() => false)) {
    return;
  }

  const deadline = Date.now() + FORM_TIMEOUT;
  while (Date.now() < deadline) {
    await dispatchDocumentKey(page, "c");
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      break;
    }
    try {
      await titleInput.waitFor({
        state: "visible",
        timeout: Math.min(2_000, remaining),
      });
      return;
    } catch {
      // Calendars or billing lock may still be settling; retry C within budget.
    }
  }

  await titleInput.waitFor({ state: "visible", timeout: 0 });
};

/** Opens an all-day draft via the `Shift+C` shortcut. */
export const openAllDayEventFormWithKeyboard = async (page: Page) => {
  await blurActiveElement(page);
  await page.locator("#mainGrid").focus();
  await page.keyboard.press("Shift+C");
  await getFormTitleInput(page).waitFor({
    state: "visible",
    timeout: FORM_TIMEOUT,
  });
};

/** Asserts the grid card for `eventTitle` shows the sidebar-editing ring. */
export const expectSidebarEditingRingOnGridEvent = async (
  page: Page,
  eventTitle: string,
) => {
  const eventButton = page
    .locator("#timedEvents")
    .getByRole("button", { name: eventTitle })
    .last();
  await expect(eventButton).toBeVisible({ timeout: FORM_TIMEOUT });
  await expect
    .poll(async () =>
      eventButton.evaluate((element) => getComputedStyle(element).boxShadow),
    )
    .toMatch(/0px 0px 0px 1px.*0px 0px 0px 3px/s);
};

/** Focuses the event card and opens its form with Enter. */
export const openEventForEditingWithKeyboard = async (
  page: Page,
  eventTitle: string,
) => {
  const titleInput = getFormTitleInput(page);
  const eventButton = page.getByRole("button", { name: eventTitle }).last();

  await eventButton.waitFor({ state: "visible", timeout: FORM_TIMEOUT });
  await eventButton.focus();
  await page.keyboard.press("Enter");
  await expect(titleInput).toHaveValue(eventTitle, { timeout: FORM_TIMEOUT });
};

/**
 * Deletes the event whose form is open, driving the action row above the
 * title by keyboard (focus + Enter on a native button, so this doubles as
 * coverage that keyboard activation works).
 */
export const deleteEventWithKeyboard = async (page: Page) => {
  const form = page.getByRole("form");
  await expect(form).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  const deleteButton = form
    .getByRole("group", { name: "Event actions" })
    .getByRole("button", { name: "Delete" });
  await deleteButton.waitFor({ state: "visible", timeout: FORM_TIMEOUT });
  await deleteButton.focus();
  await page.keyboard.press("Enter");
};

export const expectTimedEventVisible = async (
  page: Page,
  title: string,
  timeout = 8000,
) => {
  await expect(
    page.locator("#mainGrid").getByRole("button", { name: title }).last(),
  ).toBeVisible({ timeout });
};

export const expectAllDayEventVisible = async (page: Page, title: string) => {
  await expect(
    page.locator("#allDayRow").getByRole("button", { name: title }),
  ).toBeVisible({ timeout: 8000 });
};

export const expectTimedEventMissing = async (page: Page, title: string) => {
  await expect(
    page.locator("#mainGrid").getByRole("button", { name: title }),
  ).toHaveCount(0, { timeout: 8000 });
};
