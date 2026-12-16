import { expect, test } from "@playwright/test";
import { composeOccurrenceIdFromSchedule } from "@core/util/occurrence-id";
import { STORAGE_KEYS } from "../../apps/calendar-web/src/common/constants/storage.constants";
import {
  installDeterministicBrowserClock,
  openEventForEditingWithKeyboard,
  openTimedEventFormWithKeyboard,
  prepareTimedCalendarPage,
} from "../utils/event-test-utils";
import { seedLocalEvents } from "../utils/local-event-seed.util";

const SERIES_ID = "e2e00000000000000000000a1";
const OCCURRENCE_DATE = "2026-04-24";
const TITLE = "Men's Group";

async function seedTylerEvents(page: import("@playwright/test").Page) {
  const occurrenceId = composeOccurrenceIdFromSchedule(SERIES_ID, {
    kind: "timed",
    start: `${OCCURRENCE_DATE}T14:30:00.000Z`,
  });

  await seedLocalEvents(
    page,
    [
      {
        id: SERIES_ID,
        content: {
          kind: "details",
          title: TITLE,
          description: "",
          location: "Grace Bible Church, South 19th Avenue, B",
          attendees: [],
        },
        schedule: {
          kind: "timed",
          start: `${OCCURRENCE_DATE}T14:30:00.000Z`,
          end: `${OCCURRENCE_DATE}T16:15:00.000Z`,
          timeZone: "America/Denver",
        },
        recurrence: {
          kind: "series",
          rules: ["RRULE:FREQ=WEEKLY;BYDAY=WE"],
        },
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: occurrenceId,
        content: {
          kind: "details",
          title: TITLE,
          description: "",
          location: "Grace Bible Church, South 19th Avenue, B",
          attendees: [],
        },
        schedule: {
          kind: "timed",
          start: `${OCCURRENCE_DATE}T14:30:00.000Z`,
          end: `${OCCURRENCE_DATE}T16:15:00.000Z`,
          timeZone: "America/Denver",
        },
        recurrence: { kind: "occurrence", seriesId: SERIES_ID },
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    { replaceAll: true },
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#mainGrid").waitFor({ state: "visible", timeout: 15000 });
}

async function openTylerOccurrenceEdit(page: import("@playwright/test").Page) {
  await openEventForEditingWithKeyboard(page, TITLE);
  await expect(
    page.getByRole("button", { name: "Save only this event" }),
  ).toBeVisible();
  await page.getByRole("form").getByPlaceholder("Title").focus();
}

const readHintToolbarGap = async (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const tips = document.querySelector(
      '[data-testid="event-form-footer-tips"]',
    );
    const toolbar = document.querySelector(
      '[data-testid="sidebar-footer-actions"]',
    );
    const saveFooter = document.querySelector(
      '[data-testid="event-form-save-footer"]',
    );
    if (
      !(tips instanceof HTMLElement) ||
      !(toolbar instanceof HTMLElement) ||
      !(saveFooter instanceof HTMLElement)
    ) {
      return null;
    }
    const tipsRect = tips.getBoundingClientRect();
    const toolbarRect = toolbar.getBoundingClientRect();
    return {
      gapTipsToToolbar: toolbarRect.top - tipsRect.bottom,
      tipsInsideSaveFooter: saveFooter.contains(tips),
      tipsInsideStatusBar: Boolean(
        document
          .querySelector('[data-testid="sidebar-status-bar"]')
          ?.contains(tips),
      ),
    };
  });

test.beforeEach(async ({ page }) => {
  await installDeterministicBrowserClock(page);
  await page.addInitScript((storageKey) => {
    localStorage.setItem(storageKey, "completed");
  }, STORAGE_KEYS.FIRST_EVENT_DONE);
  await prepareTimedCalendarPage(page);
  await page.setViewportSize({ width: 1280, height: 800 });
});

test("event form footer hints live in the sidebar status bar above the toolbar", async ({
  page,
}, testInfo) => {
  await seedTylerEvents(page);

  await openTimedEventFormWithKeyboard(page);
  await page.getByRole("form").getByPlaceholder("Title").focus();
  const createMetrics = await readHintToolbarGap(page);
  expect(createMetrics).not.toBeNull();
  expect(createMetrics!.tipsInsideStatusBar).toBe(true);
  expect(createMetrics!.tipsInsideSaveFooter).toBe(false);
  expect(createMetrics!.gapTipsToToolbar).toBeLessThan(52);

  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await openTylerOccurrenceEdit(page);

  const occurrenceMetrics = await readHintToolbarGap(page);
  expect(occurrenceMetrics).not.toBeNull();
  expect(occurrenceMetrics!.tipsInsideStatusBar).toBe(true);
  expect(occurrenceMetrics!.tipsInsideSaveFooter).toBe(false);
  expect(occurrenceMetrics!.gapTipsToToolbar).toBeLessThan(52);
  expect(
    Math.abs(
      occurrenceMetrics!.gapTipsToToolbar - createMetrics!.gapTipsToToolbar,
    ),
  ).toBeLessThan(4);

  await page.locator("#sidebar").screenshot({
    path: testInfo.outputPath("event-form-footer-hint-occurrence-after.png"),
  });
});

test("capture Tyler occurrence sidebar before footer-hint fix", async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.CAPTURE_FOOTER_BEFORE !== "1",
    "Set CAPTURE_FOOTER_BEFORE=1 to record main-layout artifact",
  );

  await seedTylerEvents(page);
  await openTylerOccurrenceEdit(page);
  await page.locator("#sidebar").screenshot({
    path: testInfo.outputPath("before-recurring-hint-gap-1280.png"),
  });
});
