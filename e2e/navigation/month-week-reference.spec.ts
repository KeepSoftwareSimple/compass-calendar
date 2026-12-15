import { expect, type Page, test } from "@playwright/test";
import {
  dispatchDocumentKey,
  ensureSidebarOpen,
  fillTitleAndSaveEventForm,
  getEventFormTitleInput,
  getPaletteSearch,
  getSavedEventsByTitle,
  getVisibleDayDates,
  openEventForEditingWithKeyboard,
  openTimedEventFormWithKeyboard,
  pressShortcut,
} from "../utils/event-test-utils";
import {
  MONTH_REFERENCE_TIME_ZONE,
  monthReferenceCalendarNames,
  monthReferenceDates,
  monthReferenceTitles,
  prepareMonthReferencePage,
  seedMonthReferenceLocalEvents,
  setupMonthReferenceCalendarPage,
} from "../utils/month-week-reference.fixture";

test.use({
  timezoneId: MONTH_REFERENCE_TIME_ZONE,
  viewport: { width: 1440, height: 900 },
});

const draftTitle = "Project review";
const week = (date: string) => `/week/${date}`;
const grid = (page: Page) =>
  page.getByRole("region", { name: "Week calendar horizontal scroll area" });
const sidebar = (page: Page) =>
  page.getByRole("complementary", { name: "Sidebar" });
const card = (page: Page, title: string) =>
  grid(page).getByRole("button", { name: title });

async function openSeededWeek(page: Page, date: string, sidebarOpen: boolean) {
  await prepareMonthReferencePage(page, sidebarOpen);
  // The standalone web runner has no auth backend. Settle the SDK's logged-out
  // check so create can finish recording local undo history.
  await page.route("**/api/session/refresh", (route) =>
    route.fulfill({ status: 401, json: { message: "unauthorised" } }),
  );
  await page.goto(week(date), { waitUntil: "domcontentloaded" });
  await expect(grid(page)).toBeVisible();
  await seedMonthReferenceLocalEvents(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(grid(page)).toBeVisible();
  if (sidebarOpen) await ensureSidebarOpen(page);
}

async function selectQuietDate(page: Page) {
  await dispatchDocumentKey(page, "g");
  const search = getPaletteSearch(page);
  await search.fill(monthReferenceDates.quiet);
  const suggestion = page.getByRole("option", {
    name: "Go to Tue, May 19, 2026",
  });
  await expect(suggestion).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(search).toHaveCount(0);
  await expect
    .poll(() => getVisibleDayDates(page))
    .toContain(monthReferenceDates.quiet);
}

test("reference Week displays both calendar colors, the crowded day and the moved occurrence", async ({
  page,
}) => {
  await setupMonthReferenceCalendarPage(
    page,
    week(monthReferenceDates.firstOccurrence),
  );
  for (const calendarName of monthReferenceCalendarNames) {
    await expect(
      sidebar(page).getByRole("button", {
        name: `Hide ${calendarName} calendar`,
      }),
    ).toBeVisible();
  }
  for (const title of [
    ...monthReferenceTitles.packed,
    ...monthReferenceTitles.spread,
  ]) {
    await expect(card(page, title)).toHaveCount(1);
  }
  for (const index of [1, 2, 3]) {
    await expect(card(page, `Crowded: all-day ${index}`)).toHaveCount(1);
  }
  for (const index of [1, 2, 3, 4, 5, 6, 7, 8]) {
    await expect(card(page, `Crowded: meeting ${index}`)).toHaveCount(1);
  }
  await expect(
    grid(page).getByRole("button", {
      name: /Recurring Timed event: Review, moved earlier\s*, 2/,
    }),
  ).toBeVisible();
  await expect(
    grid(page).getByRole("button", {
      name: /Hidden Recurring Timed event: Daily review/,
    }),
  ).toBeVisible();

  await expect(card(page, monthReferenceTitles.overnight)).toBeVisible();

  await page
    .getByRole("button", { name: "Hide Compass Home calendar" })
    .click();
  await expect(card(page, monthReferenceTitles.packed[0])).toHaveCount(1);
  await expect(card(page, monthReferenceTitles.packed[1])).toHaveCount(0);
});

test("reference Week keeps a spanning trip across the row break and has a truly empty August week", async ({
  page,
}) => {
  await openSeededWeek(page, monthReferenceDates.firstOccurrence, false);
  await expect(card(page, monthReferenceTitles.trip)).toBeVisible();
  await page.goto(week(monthReferenceDates.tripContinuation), {
    waitUntil: "domcontentloaded",
  });
  await expect(card(page, monthReferenceTitles.trip)).toBeVisible();

  await page.goto(week(monthReferenceDates.empty), {
    waitUntil: "domcontentloaded",
  });
  await expect
    .poll(() => getVisibleDayDates(page))
    .toContain(monthReferenceDates.empty);
  await expect(
    grid(page).getByRole("button", { name: /(?:Timed|All-day) event:/i }),
  ).toHaveCount(0);
  await expect(card(page, monthReferenceTitles.trip)).toHaveCount(0);
});

test("reference Week can create on the selected date, focus the saved card and undo", async ({
  page,
}) => {
  await openSeededWeek(page, monthReferenceDates.firstOccurrence, true);
  await expect(card(page, monthReferenceTitles.packed[0])).toBeVisible();
  await selectQuietDate(page);
  await expect(
    grid(page).getByRole("button", { name: /(?:Timed|All-day) event:/i }),
  ).toHaveCount(0);
  await openTimedEventFormWithKeyboard(page);
  await expect(getEventFormTitleInput(page)).toBeFocused();
  await fillTitleAndSaveEventForm(page, draftTitle);
  await expect
    .poll(async () =>
      (await getSavedEventsByTitle(page, draftTitle)).map(({ startDate }) =>
        startDate.slice(0, 10),
      ),
    )
    .toEqual([monthReferenceDates.quiet]);

  await openEventForEditingWithKeyboard(page, draftTitle);
  await page.keyboard.press("Escape");
  await expect(getEventFormTitleInput(page)).toHaveCount(0);
  await dispatchDocumentKey(page, "g");
  const search = getPaletteSearch(page);
  await search.fill("Undo last change");
  await expect(
    page.getByRole("option", { name: /undo last change/i }),
  ).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  const savedCard = card(page, draftTitle);
  await savedCard.focus();
  await expect(savedCard).toBeFocused();
  const isMac = await page.evaluate(() =>
    navigator.platform.toLowerCase().includes("mac"),
  );
  await pressShortcut(page, "z", { ctrlKey: !isMac, metaKey: isMac });
  await expect(savedCard).toHaveCount(0);
  await expect.poll(() => getSavedEventsByTitle(page, draftTitle)).toEqual([]);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]) {
  for (const sidebarOpen of [true, false]) {
    const layout = `${viewport.width}x${viewport.height}-${sidebarOpen ? "expanded" : "collapsed"}`;
    test(
      `artifact: Week reference with two calendars (${layout})`,
      { tag: "@artifact" },
      async ({ page }, info) => {
        await page.setViewportSize(viewport);
        await setupMonthReferenceCalendarPage(
          page,
          week(monthReferenceDates.firstOccurrence),
          { sidebarOpen },
        );
        if (sidebarOpen) await ensureSidebarOpen(page);
        await expect(sidebar(page)).toHaveCount(sidebarOpen ? 1 : 0);
        const morningCard = card(page, monthReferenceTitles.packed[0]);
        await morningCard.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: info.outputPath(`week-busy-${layout}.png`),
          animations: "disabled",
        });
      },
    );

    test(
      `artifact: Week reference on an empty month and with a draft (${layout})`,
      { tag: "@artifact" },
      async ({ page }, info) => {
        await page.setViewportSize(viewport);
        await openSeededWeek(page, monthReferenceDates.empty, sidebarOpen);
        await expect(sidebar(page)).toHaveCount(sidebarOpen ? 1 : 0);
        await expect
          .poll(() => getVisibleDayDates(page))
          .toContain(monthReferenceDates.empty);
        await page.screenshot({
          path: info.outputPath(`week-empty-${layout}.png`),
          animations: "disabled",
        });

        await selectQuietDate(page);
        await openTimedEventFormWithKeyboard(page);
        await getEventFormTitleInput(page).fill(draftTitle);
        await page.keyboard.press("Tab");
        await expect(getEventFormTitleInput(page)).toHaveValue(draftTitle);
        await page.screenshot({
          path: info.outputPath(`week-draft-${layout}.png`),
          animations: "disabled",
        });
      },
    );
  }
}
