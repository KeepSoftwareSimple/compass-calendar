import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "../utils/axe-assertion";
import {
  DETERMINISTIC_E2E_CLOCK_NO_SAMPLE_EVENT,
  dismissOnboardingBeforeBoot,
  getSavedEventsByTitle,
  getViewSwitcherButton,
  pressModEnterOnFocusedElement,
  pressShortcut,
} from "../utils/event-test-utils";
import { seedLocalEvents } from "../utils/local-event-seed.util";
import {
  MONTH_REFERENCE_CLOCK,
  monthReferenceDates,
  monthReferenceEventIds,
  prepareMonthReferencePage,
  seedMonthReferenceLocalEvents,
  setupMonthReferenceCalendarPage,
} from "../utils/month-week-reference.fixture";

test.describe("Month calendar", () => {
  test.beforeEach(async ({ page }) => {
    await dismissOnboardingBeforeBoot(page);
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("starts the left grid border below the weekday header", async ({
    page,
  }) => {
    await page.goto("/month/2026-12-01", { waitUntil: "domcontentloaded" });
    const grid = page.getByRole("grid", { name: "December 2026 calendar" });
    const weekday = grid.getByRole("columnheader").first();
    const firstDate = grid.getByRole("gridcell").first();

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(grid).toHaveCSS("border-left-width", "0px");
      await expect(weekday).toHaveCSS("border-left-width", "0px");
      await expect(firstDate).toHaveCSS("border-left-width", "1px");
      const headerBox = await weekday.boundingBox();
      const dateBox = await firstDate.boundingBox();
      if (!headerBox || !dateBox) throw new Error("Missing month columns");
      expect(dateBox.x).toBeCloseTo(headerBox.x, 0);
      expect(dateBox.width).toBeCloseTo(headerBox.width, 0);
    }
  });

  test("creates and adjusts an all-day event using only clicks", async ({
    page,
  }) => {
    await page.goto("/month/2027-02-02", { waitUntil: "domcontentloaded" });
    const day = (date: string) =>
      page.getByRole("gridcell", { name: new RegExp(date) });
    await day("February 2, 2027")
      .getByRole("button", { name: /open agenda/i })
      .click();
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await agenda.getByRole("button", { name: "New all-day event" }).click();
    const newRange = page.getByRole("region", { name: "New all-day event" });
    await expect(newRange).toBeVisible();
    await day("February 4, 2027").click();
    await expect(newRange).toContainText("Feb 2, 2027 to Feb 4, 2027");
    await newRange.getByRole("button", { name: "Details" }).click();
    const details = page.getByRole("region", { name: "Event details" });
    const title = "Month pointer range";
    await details.getByRole("textbox", { name: "Title" }).fill(title);
    await details.getByRole("button", { name: "Save", exact: true }).click();
    await expect(details).toBeHidden();

    await day("February 4, 2027")
      .getByRole("button", { name: /open agenda/i })
      .click();
    await expect(
      agenda.getByRole("button", { name: new RegExp(title) }),
    ).toBeFocused();
    await agenda.getByRole("button", { name: "Adjust dates" }).click();
    const editRange = page.getByRole("region", {
      name: "Adjust all-day dates",
    });
    await expect(editRange).toBeVisible();
    await editRange.getByRole("button", { name: "Start", exact: true }).click();
    await day("February 3, 2027").click({ position: { x: 5, y: 50 } });
    await expect(editRange).toContainText("Feb 3, 2027 to Feb 4, 2027");
    await editRange.getByRole("button", { name: "Save" }).click();
    await expect(editRange).toBeHidden();
    await expect(details).toBeHidden();
    await expect
      .poll(async () =>
        (await getSavedEventsByTitle(page, title))[0]?.startDate.slice(0, 10),
      )
      .toBe("2027-02-03");
  });

  test("opens a bare Month URL at today and keeps the dated URL on refresh", async ({
    page,
  }) => {
    await page.clock.install({ time: MONTH_REFERENCE_CLOCK });
    const response = await page.goto("/month", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/month\/2026-05-05$/);
    const may = page.getByRole("grid", { name: "May 2026 calendar" });
    const today = may.getByRole("gridcell", { name: /May 5, 2026/ });
    await expect(today).toHaveAttribute("aria-selected", "true");
    const refresh = await page.reload({ waitUntil: "domcontentloaded" });
    expect(refresh?.status()).toBe(200);
    await expect(today).toHaveAttribute("aria-selected", "true");
  });

  test("keeps a single cursor, creates on the selected day and remembers it after reload", async ({
    page,
  }) => {
    await dismissOnboardingBeforeBoot(page, {
      calendarTimeZone: "America/Denver",
    });
    await page.route("**/api/session/refresh", (route) =>
      route.fulfill({ status: 401 }),
    );
    await page.clock.install();
    await page.goto("/month/2027-01-28", { waitUntil: "domcontentloaded" });
    const january = page.getByRole("grid", { name: "January 2027 calendar" });
    const january28 = january.getByRole("gridcell", {
      name: /January 28, 2027/,
    });
    await expect(january28).toBeFocused();
    await expect(january.locator('[tabindex="0"]')).toHaveCount(1);

    await page.keyboard.press("ArrowDown");
    const february = page.getByRole("grid", { name: "February 2027 calendar" });
    const february4 = february.getByRole("gridcell", {
      name: /February 4, 2027/,
    });
    await expect(february4).toBeFocused();
    await expect(page).toHaveURL(/\/month\/2027-02-04$/);

    // Browser-runner scheduling must not turn five consecutive keystrokes
    // into a pause after the ambiguous "11" prefix, and "a" closes the time.
    const beforeTyping = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(beforeTyping + 1_000);
    await page.keyboard.type("1130a");
    await page.clock.resume();
    const details = page.getByRole("region", { name: "Event details" });
    await expect(details).toBeVisible();
    const title = "Month keyboard review";
    await details.getByRole("textbox").first().fill(title);
    await pressModEnterOnFocusedElement(page);
    await expect(details).toBeHidden();
    await expect
      .poll(async () => (await getSavedEventsByTitle(page, title)).length)
      .toBe(1);
    const saved = await getSavedEventsByTitle(page, title);
    expect(Date.parse(saved[0].startDate)).toBe(
      Date.parse("2027-02-04T11:30:00-07:00"),
    );

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(february4).toHaveAttribute("aria-selected", "true");
    await february4.focus();
    await page.keyboard.press("Enter");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    const item = agenda.getByRole("button", { name: new RegExp(title) });
    await expect(item).toBeFocused();
    await page.keyboard.press("Alt+Shift+ArrowRight");
    await expect(page).toHaveURL(/\/month\/2027-02-11$/);
    await expect(item).toBeFocused();
    await expect
      .poll(async () =>
        Date.parse((await getSavedEventsByTitle(page, title))[0].startDate),
      )
      .toBe(Date.parse("2027-02-11T11:30:00-07:00"));

    const modifier = await page.evaluate(() =>
      navigator.platform.toLowerCase().includes("mac")
        ? { metaKey: true }
        : { ctrlKey: true },
    );
    await pressShortcut(page, "k", modifier);
    await expect(
      page.getByRole("option", { name: /Undo last change/ }),
    ).toBeEnabled();
    await page.keyboard.press("Escape");
    await pressShortcut(page, "z", modifier);
    await expect
      .poll(async () =>
        Date.parse((await getSavedEventsByTitle(page, title))[0].startDate),
      )
      .toBe(Date.parse("2027-02-04T11:30:00-07:00"));
    await pressShortcut(page, "z", { ...modifier, shiftKey: true });
    await expect
      .poll(async () =>
        Date.parse((await getSavedEventsByTitle(page, title))[0].startDate),
      )
      .toBe(Date.parse("2027-02-11T11:30:00-07:00"));
    await expect(item).toBeFocused();
    await page.keyboard.press("w");
    await expect(
      page.getByRole("button", { name: /Timed event: Month keyboard review/ }),
    ).toBeVisible();
    await page.keyboard.press("m");
    await expect(page).toHaveURL(/\/month\/2027-02-11$/);
  });

  test("keeps weekday labels visible when a short Month grid scrolls", async ({
    page,
  }) => {
    // Pin today far from January 2027: sample events seeded around the real
    // date would otherwise show a banner above the grid on some days.
    await page.clock.install({ time: MONTH_REFERENCE_CLOCK });
    await page.setViewportSize({ width: 1080, height: 460 });
    await page.goto("/month/2027-01-30", { waitUntil: "domcontentloaded" });
    const grid = page.getByRole("grid", { name: "January 2027 calendar" });
    await expect(
      grid.getByRole("gridcell", { name: /January 30, 2027/ }),
    ).toBeFocused();
    const scroll = await grid.evaluate((table) => {
      const scroller = table.parentElement!;
      scroller.scrollTop = scroller.scrollHeight;
      return scroller.scrollTop;
    });
    expect(scroll).toBeGreaterThan(0);
    const weekday = await grid
      .getByRole("columnheader", { name: "Saturday" })
      .boundingBox();
    // Read the scroller's top after the header, so both share one layout.
    const top = await grid.evaluate(
      (table) => table.parentElement!.getBoundingClientRect().top,
    );
    expect(weekday!.y).toBeGreaterThanOrEqual(top);
    expect(weekday!.y + weekday!.height).toBeLessThanOrEqual(top + 32);
  });

  test("starts timed and all-day drafts from an empty day agenda", async ({
    page,
  }) => {
    await page.goto("/month/2027-01-28", { waitUntil: "domcontentloaded" });
    const day = page.getByRole("gridcell", { name: /January 28, 2027/ });
    await expect(day).toBeFocused();
    await page.keyboard.press("Space");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await expect(agenda.getByText("No events.")).toBeVisible();
    await expect(
      agenda.getByRole("button", { name: "New event", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toBeVisible();

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(day).toBeFocused();
    await page.keyboard.press("Space");
    await agenda.getByRole("button", { name: "New all-day event" }).click();
    const range = page.getByRole("region", { name: "New all-day event" });
    await expect(range).toContainText("Jan 28, 2027");
    await page.keyboard.press("ArrowRight");
    await expect(range).toContainText("Jan 28, 2027 to Jan 29, 2027");
    await page.keyboard.press("Escape");
    await expect(day).toBeFocused();
  });

  test("draws a new all-day draft across its dates until it is saved", async ({
    page,
  }) => {
    await page.goto("/month/2027-03-09", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("gridcell", { name: /March 9, 2027/ }),
    ).toBeFocused();
    await page.keyboard.press("Shift+c");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    const details = page.getByRole("region", { name: "Event details" });
    await expect(details).toBeVisible();
    const grid = page.getByRole("grid", { name: "March 2027 calendar" });
    const draft = grid.getByRole("button", { name: /draft, not saved yet/ });
    await expect(draft).toHaveCount(3);

    const title = "Spring offsite";
    await details.getByRole("textbox").first().fill(title);
    await expect(
      grid.getByRole("button", {
        name: new RegExp(`${title}.*draft, not saved yet`),
      }),
    ).toHaveCount(3);

    await pressModEnterOnFocusedElement(page);
    await expect(details).toBeHidden();
    await expect(draft).toHaveCount(0);
    await expect(
      grid.getByRole("button", { name: new RegExp(title) }),
    ).toHaveCount(3);
  });

  test("creates, flips, shrinks and resizes an all-day range with the keyboard", async ({
    page,
  }) => {
    await page.goto("/month/2027-01-31", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("gridcell", { name: /January 31, 2027/ }),
    ).toBeFocused();
    await page.keyboard.press("Shift+c");
    const range = page.getByRole("region", { name: "New all-day event" });
    await expect(range).toContainText("Jan 31, 2027");
    await page.keyboard.press("ArrowRight");
    await expect(range).toContainText("Jan 31, 2027 to Feb 1, 2027");
    await expect(
      page.getByRole("gridcell", { name: /February 1, 2027/ }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(range).toContainText("moving start");
    await page.keyboard.press("ArrowRight");
    await expect(range).not.toContainText("moving");
    await page.keyboard.press("ArrowRight");
    await expect(range).toContainText("Feb 1, 2027 to Feb 2, 2027");
    await expect(range).toContainText("moving end");

    await page.keyboard.press("Enter");
    const details = page.getByRole("region", { name: "Event details" });
    const title = "All-day Month range";
    await details.getByRole("textbox").first().fill(title);
    await pressModEnterOnFocusedElement(page);
    await expect(details).toBeHidden();
    const saved = async () => (await getSavedEventsByTitle(page, title))[0];
    await expect
      .poll(async () => (await saved())?.startDate?.slice(0, 10))
      .toBe("2027-02-01");
    expect((await saved())?.endDate?.slice(0, 10)).toBe("2027-02-03");

    await page.keyboard.press("Enter");
    await expect(
      page
        .getByRole("region", { name: "Day agenda" })
        .getByRole("button", { name: new RegExp(title) }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Enter");
    const editing = page.getByRole("region", { name: "Adjust all-day dates" });
    await expect(editing).toContainText(
      "Feb 1, 2027 to Feb 2, 2027 · moving end",
    );
    await page.keyboard.press("ArrowLeft");
    await expect(editing).not.toContainText("moving");
    await page.keyboard.press("Escape");
    await expect(editing).toBeHidden();
    expect((await saved())?.endDate?.slice(0, 10)).toBe("2027-02-03");

    await expect(
      page
        .getByRole("region", { name: "Day agenda" })
        .getByRole("button", { name: new RegExp(title) }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await expect(editing).toBeHidden();
    await expect(details).toBeHidden();
    await expect
      .poll(async () => (await saved())?.endDate?.slice(0, 10))
      .toBe("2027-02-02");
    await expect(
      page
        .getByRole("region", { name: "Day agenda" })
        .getByRole("button", { name: new RegExp(title) }),
    ).toBeFocused();
  });

  test("moves only the start or end with the date keys and saves on Enter", async ({
    page,
  }) => {
    const title = "Edge keys trip";
    await page.goto("/month/2027-02-26", { waitUntil: "domcontentloaded" });
    await seedLocalEvents(page, [
      {
        id: "73aee7123000000000000003",
        content: { kind: "details", title, description: "" },
        schedule: { kind: "allDay", start: "2027-02-25", end: "2027-03-02" },
        createdAt: "2027-01-28T00:00:00Z",
      },
    ]);
    await page.reload({ waitUntil: "domcontentloaded" });
    const cell = page.getByRole("gridcell", { name: /February 26, 2027/ });
    await cell.focus();
    await page.keyboard.press("Enter");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await expect(
      agenda.getByRole("button", { name: new RegExp(title) }),
    ).toBeFocused();
    await agenda.getByRole("button", { name: /^Adjust dates/ }).click();
    const range = page.getByRole("region", { name: "Adjust all-day dates" });
    await expect(range).toContainText("Feb 25, 2027 to Mar 1, 2027");
    await expect(range).toContainText("moving end");

    // Tab picks the start, like edge focus in Week; arrows move only it.
    await page.keyboard.press("Tab");
    await expect(range.getByRole("button", { name: "Start" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.keyboard.press("ArrowRight");
    await expect(range).toContainText("Feb 26, 2027 to Mar 1, 2027");
    // The event moves with the keys before anything is saved.
    await expect(
      page
        .getByRole("gridcell", { name: /February 25, 2027/ })
        .getByRole("button", { name: new RegExp(title) }),
    ).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(range).toBeHidden();
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toBeHidden();
    await expect
      .poll(async () =>
        (await getSavedEventsByTitle(page, title))[0]?.startDate.slice(0, 10),
      )
      .toBe("2027-02-26");
    expect(
      (await getSavedEventsByTitle(page, title))[0]?.endDate.slice(0, 10),
    ).toBe("2027-03-02");

    // The saved edit settles: the view stays on one month and one day.
    await expect(page).toHaveURL(/\/month\/2027-02-26$/);
    const urls: string[] = [];
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) urls.push(frame.url());
    });
    await page.waitForTimeout(1500);
    expect(urls).toEqual([]);
    await expect(
      agenda.getByRole("button", { name: new RegExp(title) }),
    ).toBeFocused();
  });

  test("opens an empty day from a cell click and steps the agenda by day", async ({
    page,
  }) => {
    await page.goto("/month/2027-02-01", { waitUntil: "domcontentloaded" });
    const cell = page.getByRole("gridcell", {
      name: /February 2, 2027, 0 events/,
    });
    await cell.click({ position: { x: 12, y: 48 } });
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await expect(agenda.getByRole("heading")).toHaveText("Tuesday, February 2");
    await agenda.getByRole("button", { name: "Next day" }).click();
    await expect(agenda.getByRole("heading")).toHaveText(
      "Wednesday, February 3",
    );
    await expect(page).toHaveURL(/\/month\/2027-02-03$/);
    await agenda.getByRole("button", { name: "Previous day" }).click();
    await expect(agenda.getByRole("heading")).toHaveText("Tuesday, February 2");
    await expect(page).toHaveURL(/\/month\/2027-02-02$/);
  });

  test("opens and closes a quiet day from the date label without a keyboard", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/month/2027-02-01", { waitUntil: "domcontentloaded" });
    const date = page.getByRole("gridcell", { name: /February 2, 2027/ });
    await date
      .getByRole("button", { name: /open agenda for Tuesday, February 2/ })
      .click();
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await expect(agenda.getByRole("heading")).toHaveText("Tuesday, February 2");
    await agenda.getByRole("button", { name: "Close day agenda" }).click();
    await expect(agenda).toBeHidden();
    await expect(date).toBeFocused();
    await date
      .getByRole("button", { name: /open agenda for Tuesday, February 2/ })
      .click();
    await agenda.getByRole("button", { name: /New all-day event/ }).click();
    await expect(
      page.getByRole("region", { name: "New all-day event" }),
    ).toBeVisible();
  });

  test("won’t open another draft during an all-day range and cancels on Back", async ({
    page,
  }) => {
    await page.goto("/month/2027-01-31", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("gridcell", { name: /January 31, 2027/ }),
    ).toBeFocused();
    await page.keyboard.press("Shift+c");
    const range = page.getByRole("region", { name: "New all-day event" });
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/\/month\/2027-02-01$/);
    await expect(range).toContainText("Jan 31, 2027 to Feb 1, 2027");

    await page.keyboard.press("c");
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toBeHidden();
    await expect(range).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/month\/2027-01-31$/);
    await expect(range).toBeHidden();
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toBeHidden();
  });

  test("won’t overwrite an all-day event changed while selecting new dates", async ({
    page,
  }) => {
    const seed = {
      id: "73aee7123000000000000001",
      content: {
        kind: "details",
        title: "Externally changed trip",
        description: "",
      },
      schedule: { kind: "allDay", start: "2027-02-01", end: "2027-02-03" },
      createdAt: "2027-01-28T00:00:00Z",
    };
    await page.goto("/month/2027-02-01", { waitUntil: "domcontentloaded" });
    await seedLocalEvents(page, [seed]);
    await page.reload({ waitUntil: "domcontentloaded" });
    const cell = page.getByRole("gridcell", { name: /February 1, 2027/ });
    await expect(
      cell.getByRole("button", { name: /Externally changed trip/ }),
    ).toBeVisible();
    await cell.focus();
    await page.keyboard.press("Enter");
    await expect(
      page
        .getByRole("region", { name: "Day agenda" })
        .getByRole("button", { name: /Externally changed trip/ }),
    ).toBeFocused();

    await page.keyboard.press("Shift+Enter");
    const range = page.getByRole("region", { name: "Adjust all-day dates" });
    await expect(range).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await seedLocalEvents(page, [
      { ...seed, schedule: { ...seed.schedule, end: "2027-02-05" } },
    ]);
    await page.keyboard.press("Enter");
    await expect(range).toBeHidden();
    await expect(
      page.getByText(/This event changed or is no longer editable/),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toBeHidden();
    await expect
      .poll(async () =>
        (
          await getSavedEventsByTitle(page, "Externally changed trip")
        )[0]?.endDate.slice(0, 10),
      )
      .toBe("2027-02-05");
  });

  test("supports standard paging and lets the focused surface own arrow keys", async ({
    page,
  }) => {
    await setupMonthReferenceCalendarPage(page, "/month/2026-05-05");
    const may = page.getByRole("grid", { name: "May 2026 calendar" });
    const may5 = may.getByRole("gridcell", {
      name: /^Tuesday, May 5, 2026, 12 events/,
    });
    await expect(may5).toBeFocused();

    await page.keyboard.press("Space");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    const items = agenda.getByRole("listitem");
    await expect(items.first().getByRole("button")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(1).getByRole("button")).toBeFocused();
    await expect(page).toHaveURL(/\/month\/2026-05-05$/);

    // Moving focus back to the grid does not require first closing the agenda.
    await may5.focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      may.getByRole("gridcell", { name: /May 6, 2026/ }),
    ).toBeFocused();
    await expect(agenda).toBeHidden();

    await page.keyboard.press("PageDown");
    await expect(
      page.getByRole("gridcell", { name: /June 6, 2026/ }),
    ).toBeFocused();
    await page.keyboard.press("PageUp");
    const may6 = may.getByRole("gridcell", { name: /May 6, 2026/ });
    await expect(may6).toBeFocused();

    await page.emulateMedia({ forcedColors: "active" });
    await expect(may6).toHaveCSS("outline-style", "solid");
    await expect(may6).toHaveCSS("outline-width", "2px");
  });

  test("preserves the preferred month day until the user explicitly selects a date", async ({
    page,
  }) => {
    // A running sample event puts an Up Next card in the bottom-left stack,
    // over the February 28 cell this test clicks.
    await page.clock.install({ time: DETERMINISTIC_E2E_CLOCK_NO_SAMPLE_EVENT });
    await page.goto("/month/2027-01-31", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("gridcell", { name: /January 31, 2027/ }),
    ).toBeFocused();
    await page.keyboard.press("k");
    await expect(
      page.getByRole("gridcell", { name: /February 28, 2027/ }),
    ).toBeFocused();
    await page.keyboard.press("k");
    await expect(
      page.getByRole("gridcell", { name: /March 31, 2027/ }),
    ).toBeFocused();
    await page.keyboard.press("j");
    const february28 = page.getByRole("gridcell", {
      name: /February 28, 2027/,
    });
    await expect(february28).toBeFocused();
    await february28.click();
    await page.keyboard.press("k");
    await expect(
      page.getByRole("gridcell", { name: /March 28, 2027/ }),
    ).toBeFocused();
  });

  test("preserves the selected date from Month to Day and back", async ({
    page,
  }) => {
    await page.goto("/month/2027-02-17");
    const cell = page.getByRole("gridcell", { name: /February 17, 2027/ });
    await expect(cell).toBeFocused();
    await page.keyboard.press("d");
    await expect(page).toHaveURL(/day\/2027-02-17$/);
    await expect(getViewSwitcherButton(page)).toBeVisible();
    await page.keyboard.press("m");
    await expect(page).toHaveURL(/month\/2027-02-17$/);
    await expect(cell).toBeFocused();
  });

  test("Home and End focus the edges of the selected grid row", async ({
    page,
  }) => {
    await page.goto("/month/2027-02-17");
    const cell = (date: string) =>
      page.getByRole("gridcell", { name: new RegExp(date) });
    await expect(cell("February 17, 2027")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(cell("February 14, 2027")).toBeFocused();
    await page.keyboard.press("End");
    await expect(cell("February 20, 2027")).toBeFocused();
    await expect(page).toHaveURL(/month\/2027-02-20$/);
  });

  test("focuses a day by two-digit jump without opening it or creating a draft", async ({
    page,
  }) => {
    await page.goto("/month/2027-02-01", { waitUntil: "domcontentloaded" });
    const selected = page.getByRole("gridcell", { name: /February 1, 2027/ });
    await expect(selected).toBeFocused();
    await page.keyboard.press("f");
    await page.keyboard.type("31");
    await expect(page).toHaveURL(/\/month\/2027-02-01$/);
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toHaveCount(0);
    await page.keyboard.press("f");
    await page.keyboard.type("17");
    await expect(page).toHaveURL(/\/month\/2027-02-17$/);
    await expect(
      page.getByRole("gridcell", { name: /February 17, 2027/ }),
    ).toBeFocused();
    await expect(page.getByRole("region", { name: "Day agenda" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toHaveCount(0);
  });

  test("date jump works with focus on the page and Esc always leaves it", async ({
    page,
  }) => {
    await page.goto("/month/2027-02-01", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("gridcell", { name: /February 1, 2027/ }),
    ).toBeFocused();
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    const label = page
      .getByRole("gridcell", { name: /February 11, 2027/ })
      .getByText("11", { exact: true });
    await page.keyboard.press("f");
    await expect(label).toHaveClass(/c-keycap/);
    await page.keyboard.press("Escape");
    await expect(label).not.toHaveClass(/c-keycap/);
    await page.keyboard.press("f");
    await page.keyboard.type("11");
    await expect(page).toHaveURL(/\/month\/2027-02-11$/);
    await expect(
      page.getByRole("gridcell", { name: /February 11, 2027/ }),
    ).toBeFocused();
  });

  test("rejects an impossible time and keeps unsaved details when navigation is cancelled", async ({
    page,
  }) => {
    await page.goto("/month/2027-02-01", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("gridcell", { name: /February 1, 2027/ }),
    ).toBeFocused();
    await page.keyboard.type("2967");
    await expect(
      page.getByRole("status").filter({ hasText: "That isn’t a valid time." }),
    ).toBeVisible();
    const details = page.getByRole("region", { name: "Event details" });
    await expect(details).toHaveCount(0);
    await page.keyboard.press("c");
    await expect(details).toBeVisible();
    const title = details.getByRole("textbox").first();
    await title.fill("Keep this draft");
    await page.getByRole("button", { name: "Next month" }).click();
    const confirm = page.getByRole("dialog", {
      name: "Discard unsaved changes?",
    });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(title).toHaveValue("Keep this draft");
    await expect(page).toHaveURL(/\/month\/2027-02-01$/);
    await page.getByRole("button", { name: "Next month" }).click();
    await confirm.getByRole("button", { name: "Discard" }).click();
    await expect(page).toHaveURL(/\/month\/2027-03-01$/);
    await expect(details).toHaveCount(0);
    expect(await getSavedEventsByTitle(page, "Keep this draft")).toEqual([]);
  });

  test("switches from a selected Week day by shortcut, header, and command palette", async ({
    page,
  }) => {
    await page.goto("/week/2027-02-14", { waitUntil: "domcontentloaded" });
    await expect(getViewSwitcherButton(page)).toBeVisible();
    await page.keyboard.press("f");
    await page.keyboard.press("m");
    await expect(page).toHaveURL(/\/week\/2027-02-14$/);
    await expect(page.locator('[title="20270215"]')).toHaveAttribute(
      "data-jump-day",
      "true",
    );
    await page.keyboard.press("Escape");
    await page.keyboard.press("m");
    await expect(
      page.getByRole("grid", { name: "February 2027 calendar" }),
    ).toBeVisible();

    const selected = page.getByRole("gridcell", { selected: true });
    await expect(selected).toHaveCount(1);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/\/month\/2027-02-20$/);
    await page.setViewportSize({ width: 900, height: 768 });
    await page.keyboard.press("w");
    await expect(page).toHaveURL(
      /\/week\/2027-02-\d\d\?monthSelectedDay=2027-02-20$/,
    );
    await expect(page.locator('[title="20270220"]')).toHaveAttribute(
      "data-jump-day",
      "true",
    );
    await page.keyboard.press("m");
    await expect(page).toHaveURL(/\/month\/2027-02-20$/);
    await page.keyboard.press("w");

    await getViewSwitcherButton(page).click();
    await page.getByRole("option", { name: "Month" }).click();
    await expect(page).toHaveURL(/\/month\/2027-02-20$/);
    await page.keyboard.press("w");
    const modifier = await page.evaluate(() =>
      navigator.platform.toLowerCase().includes("mac")
        ? { metaKey: true }
        : { ctrlKey: true },
    );
    await pressShortcut(page, "k", modifier);
    await page.getByRole("option", { name: /Go to Month/ }).click();
    await expect(page).toHaveURL(/\/month\/2027-02-20$/);
  });

  test("preserves the selected Month date through direct shortcut practice", async ({
    page,
  }) => {
    await page.goto("/week/2027-02-14?monthSelectedDay=2027-02-20&play=1", {
      waitUntil: "domcontentloaded",
    });
    const practice = page.getByRole("region", { name: "Shortcut practice" });
    await expect(
      practice.getByRole("heading", { name: "Learn Compass by doing" }),
    ).toBeVisible();
    await expect(page).not.toHaveURL(/play=/);

    await practice.getByRole("button", { name: "Go to calendar" }).click();
    await expect(practice).toBeHidden();
    await getViewSwitcherButton(page).click();
    await page.getByRole("option", { name: "Month" }).click();
    await expect(page).toHaveURL(/\/month\/2027-02-20$/);
    const month = page.getByRole("grid", { name: "February 2027 calendar" });
    await expect(
      month.getByRole("gridcell", {
        name: /February 20, 2027/,
        selected: true,
      }),
    ).toBeFocused();
  });

  test("keeps cached May results while the cursor moves without another range read", async ({
    page,
  }) => {
    const listReads: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      // Up Next has its own narrow read. Measure only calendar-month loads.
      if (request.method() !== "GET" || url.pathname !== "/api/event") return;
      const start = Date.parse(url.searchParams.get("start") ?? "");
      const end = Date.parse(url.searchParams.get("end") ?? "");
      if (end - start >= 28 * 24 * 60 * 60 * 1000) listReads.push(url.search);
    });
    await setupMonthReferenceCalendarPage(
      page,
      `/month/${monthReferenceDates.packed}`,
      { sidebarOpen: false },
    );
    const packed = page.getByRole("gridcell", {
      name: /May 4, 2026, 3 events/,
    });
    await expect(packed).toBeVisible();
    expect(listReads).toHaveLength(1);
    await packed.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect(
      page.getByRole("gridcell", { name: /May 5, 2026, 12 events/ }),
    ).toBeFocused();
    expect(listReads).toHaveLength(1);
    await page.keyboard.press("k");
    await expect(
      page.getByRole("grid", { name: "June 2026 calendar" }),
    ).toBeVisible();
    await expect.poll(() => listReads.length).toBe(2);
    await page.keyboard.press("j");
    await expect(packed).toBeVisible();
    expect(listReads).toHaveLength(2);
  });

  test("rolls back an optimistically moved provider event to its date and focus", async ({
    page,
  }) => {
    await setupMonthReferenceCalendarPage(
      page,
      `/month/${monthReferenceDates.packed}`,
      { sidebarOpen: false },
    );
    // Date changes must not tear down the live Month interaction surface.
    // A result can arrive as soon as history updates, before the new grid paints.
    const monthSurface = await page.getByRole("main").elementHandle();
    let rejectMove = () => {};
    const response = new Promise<void>((resolve) => {
      rejectMove = resolve;
    });
    const eventId = monthReferenceEventIds.packed[0];
    let attempts = 0;
    await page.route(`**/api/event/${eventId}`, async (route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      attempts += 1;
      await response;
      await route.fulfill({
        status: 409,
        json: { message: "Calendar changed during the move" },
      });
    });

    const packed = page.getByRole("gridcell", {
      name: /May 4, 2026, 3 events/,
    });
    await packed.focus();
    await page.keyboard.press("Enter");
    const item = page
      .getByRole("region", { name: "Day agenda" })
      .getByRole("button", { name: /Packed: stand-up/ });
    await expect(item).toBeFocused();
    try {
      await page.keyboard.press("Alt+Shift+ArrowLeft");
      await expect.poll(() => attempts).toBe(1);
      await expect(page).toHaveURL(/\/month\/2026-04-27$/);
    } finally {
      rejectMove();
    }
    await expect(page).toHaveURL(/\/month\/2026-05-04$/);
    await expect(item).toBeFocused();
    await expect(packed).toBeVisible();
    expect(await monthSurface?.evaluate((node) => node.isConnected)).toBe(true);
  });

  test("omits the hidden occurrence from the Month grid and agenda", async ({
    page,
  }) => {
    await setupMonthReferenceCalendarPage(
      page,
      `/month/${monthReferenceDates.hidden}`,
    );
    const cell = page.getByRole("gridcell", {
      name: /^Thursday, May 7, 2026, 1 event\b/,
    });
    const picker = page.getByTestId("Month picker");
    await expect(picker).toBeVisible();
    await expect(picker.locator(".react-datepicker__day--in-view")).toHaveCount(
      0,
    );
    await expect(
      cell.getByRole("button", { name: /Overnight handoff/ }),
    ).toBeVisible();
    await expect(cell.getByText(/Hidden event|Daily review/)).toHaveCount(0);
    await cell.focus();
    await page.keyboard.press("Enter");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await expect(agenda.getByRole("listitem")).toHaveCount(1);
    await expect(agenda.getByText(/Overnight handoff/)).toBeVisible();
    await expect(agenda.getByText(/Hidden event|Daily review/)).toHaveCount(0);
  });

  test("reaches event 12 through the dense agenda and passes an accessibility scan", async ({
    page,
  }) => {
    await prepareMonthReferencePage(page, false);
    const path = `/month/${monthReferenceDates.crowded}`;
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("grid", { name: "May 2026 calendar" }),
    ).toBeVisible();
    await page.waitForFunction(
      () =>
        localStorage.getItem("compass.migration.demo-data-seed-v2") ===
        "completed",
    );
    await seedMonthReferenceLocalEvents(page);
    await page.reload({ waitUntil: "domcontentloaded" });

    const crowded = page.getByRole("gridcell", {
      name: /May 5, 2026, 12 events/,
    });
    await expect(crowded.getByRole("button", { name: /more/ })).toBeVisible();
    await expectNoAxeViolations(page, { checkpoint: "Month grid" });
    await crowded.focus();
    await page.keyboard.type("12");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await expect(agenda.getByRole("listitem")).toHaveCount(12);
    await expect(
      agenda.getByRole("listitem").nth(11).getByRole("button"),
    ).toBeFocused();
    await expectNoAxeViolations(page, { checkpoint: "Month agenda" });
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Event details" })
        .getByRole("textbox")
        .first(),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(
      agenda.getByRole("listitem").nth(11).getByRole("button"),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(crowded).toBeFocused();
    await page.keyboard.press("Tab");
    const more = crowded.getByRole("button", { name: /more/ });
    await expect(more).toBeFocused();
    await page.keyboard.press("Space");
    await expect(agenda).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
  });

  test("moves an all-day event on the grid while its dates are edited", async ({
    page,
  }) => {
    const title = "Live all-day trip";
    await page.goto("/month/2027-02-01", { waitUntil: "domcontentloaded" });
    await seedLocalEvents(page, [
      {
        id: "73aee7123000000000000002",
        content: { kind: "details", title, description: "" },
        schedule: { kind: "allDay", start: "2027-02-01", end: "2027-02-02" },
        createdAt: "2027-01-28T00:00:00Z",
      },
    ]);
    await page.reload({ waitUntil: "domcontentloaded" });
    const event = (day: number) =>
      page
        .getByRole("gridcell", { name: new RegExp(`February ${day}, 2027`) })
        .getByRole("button", { name: new RegExp(title) });
    await event(1).click();
    const details = page.getByRole("region", { name: "Event details" });
    await expect(details).toBeVisible();

    const endDate = details.getByTitle("Pick End Date");
    await endDate.click();
    await endDate.fill("02.03.27");
    await endDate.press("Enter");

    await expect(event(1)).toBeVisible();
    await expect(event(2)).toBeVisible();
    await expect(event(3)).toBeVisible();
    expect(
      (await getSavedEventsByTitle(page, title))[0]?.endDate.slice(0, 10),
    ).toBe("2027-02-02");
  });

  test("returns focus to the month grid after deleting the open event", async ({
    page,
  }) => {
    const title = "Month delete focus check";
    await page.goto("/month/2027-02-04", { waitUntil: "domcontentloaded" });
    const cell = page.getByRole("gridcell", { name: /February 4, 2027/ });
    await expect(cell).toBeFocused();
    await page.keyboard.type("1130a");
    const details = page.getByRole("region", { name: "Event details" });
    await expect(details).toBeVisible();
    await details.getByRole("textbox").first().fill(title);
    await pressModEnterOnFocusedElement(page);
    await expect(details).toBeHidden();
    await cell.getByRole("button", { name: new RegExp(title) }).click();
    await expect(details).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await details.getByRole("button", { name: "Delete" }).click();
    await expect(details).toBeHidden();
    await expect(cell).toBeFocused();
  });
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]) {
  for (const sidebarOpen of [true, false]) {
    test(`@artifact Month at ${viewport.width}px with sidebar ${sidebarOpen ? "open" : "closed"}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await setupMonthReferenceCalendarPage(
        page,
        `/month/${monthReferenceDates.crowded}`,
        { sidebarOpen },
      );
      const grid = page.getByRole("grid", { name: "May 2026 calendar" });
      await expect(
        grid.getByRole("gridcell", { name: /May 5, 2026, 12 events/ }),
      ).toBeVisible();
      await expect(grid.getByRole("columnheader")).toHaveCount(7);
      await expect(grid.getByRole("row")).toHaveCount(7);
      await page.screenshot({
        path: testInfo.outputPath("month.png"),
        animations: "disabled",
      });
    });
  }
}
