import { expect, test } from "@playwright/test";
import { composeOccurrenceIdFromSchedule } from "@core/util/occurrence-id";
import {
  installDeterministicBrowserClock,
  openEventForEditingWithKeyboard,
  openTimedEventFormWithKeyboard,
  prepareTimedCalendarPage,
} from "../utils/event-test-utils";
import { seedLocalEvents } from "../utils/local-event-seed.util";

const SERIES_ID = "e2e00000000000000000000a1";
const OCCURRENCE_DATE = "2026-04-24";

const measureHintToToolbarGap = async (
  page: import("@playwright/test").Page,
) => {
  const tips = page.getByTestId("event-form-footer-tips");
  const toolbar = page.getByTestId("sidebar-footer-actions");
  await expect(tips).toBeVisible();
  await expect(toolbar).toBeVisible();

  return page.evaluate(() => {
    const tipsEl = document.querySelector(
      '[data-testid="event-form-footer-tips"]',
    );
    const toolbarEl = document.querySelector(
      '[data-testid="sidebar-footer-actions"]',
    );
    const statusEl = document
      .querySelector("#sidebar")
      ?.querySelector('[role="status"]');
    if (!(tipsEl instanceof HTMLElement && toolbarEl instanceof HTMLElement)) {
      return null;
    }
    const tipsRect = tipsEl.getBoundingClientRect();
    const toolbarRect = toolbarEl.getBoundingClientRect();
    const statusRect =
      statusEl instanceof HTMLElement ? statusEl.getBoundingClientRect() : null;
    const gapToToolbar = toolbarRect.top - tipsRect.bottom;
    const gapViaStatus =
      statusRect && statusRect.height > 0
        ? toolbarRect.top - statusRect.bottom
        : null;
    return {
      gapToToolbar,
      gapViaStatus,
      statusHeight: statusRect?.height ?? 0,
    };
  });
};

test.beforeEach(async ({ page }) => {
  await installDeterministicBrowserClock(page);
  await prepareTimedCalendarPage(page);
  await page.setViewportSize({ width: 1280, height: 800 });
});

test("footer hints sit just above the sidebar toolbar for create and recurring occurrence edits", async ({
  page,
}, testInfo) => {
  const occurrenceId = composeOccurrenceIdFromSchedule(SERIES_ID, {
    kind: "timed",
    start: `${OCCURRENCE_DATE}T15:00:00.000Z`,
  });

  await seedLocalEvents(
    page,
    [
      {
        id: SERIES_ID,
        content: {
          kind: "details",
          title: "Recurring standup",
          description: "",
        },
        schedule: {
          kind: "timed",
          start: `${OCCURRENCE_DATE}T15:00:00.000Z`,
          end: `${OCCURRENCE_DATE}T15:30:00.000Z`,
          timeZone: "UTC",
        },
        recurrence: {
          kind: "series",
          rules: ["RRULE:FREQ=WEEKLY;BYDAY=TH"],
        },
        createdAt: "2026-04-20T10:00:00.000Z",
      },
      {
        id: occurrenceId,
        content: {
          kind: "details",
          title: "Recurring standup",
          description: "",
        },
        schedule: {
          kind: "timed",
          start: `${OCCURRENCE_DATE}T15:00:00.000Z`,
          end: `${OCCURRENCE_DATE}T15:30:00.000Z`,
          timeZone: "UTC",
        },
        recurrence: { kind: "occurrence", seriesId: SERIES_ID },
        createdAt: "2026-04-20T10:00:00.000Z",
      },
    ],
    { replaceAll: true },
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#mainGrid").waitFor({ state: "visible", timeout: 15000 });

  await openTimedEventFormWithKeyboard(page);
  await page.getByRole("form").getByPlaceholder("Title").focus();
  const createGap = await measureHintToToolbarGap(page);
  expect(createGap).not.toBeNull();
  expect(createGap!.gapToToolbar).toBeLessThan(48);

  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await openEventForEditingWithKeyboard(page, "Recurring standup");
  await expect(
    page.getByRole("button", { name: "Save only this event" }),
  ).toBeVisible();
  await page.getByRole("form").getByPlaceholder("Title").focus();

  const recurringGap = await measureHintToToolbarGap(page);
  expect(recurringGap).not.toBeNull();
  expect(recurringGap!.gapToToolbar).toBeLessThan(48);
  expect(
    Math.abs(recurringGap!.gapToToolbar - createGap!.gapToToolbar),
  ).toBeLessThan(8);

  await page.locator("#sidebar").screenshot({
    path: testInfo.outputPath("event-form-footer-hint-recurring.png"),
  });

  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await openTimedEventFormWithKeyboard(page);
  await page.getByRole("form").getByPlaceholder("Title").focus();
  await page.locator("#sidebar").screenshot({
    path: testInfo.outputPath("event-form-footer-hint-create.png"),
  });
});
