import { expect, test } from "@playwright/test";
import {
  installDeterministicBrowserClock,
  openEventForEditingWithKeyboard,
  prepareTimedCalendarPage,
} from "../utils/event-test-utils";
import { seedLocalEvents } from "../utils/local-event-seed.util";

const EVENT_TITLE = "Keyboard schedule color hints";

test("shows date, time, and color keycaps on the event form", async ({
  page,
}, testInfo) => {
  await installDeterministicBrowserClock(page);
  await prepareTimedCalendarPage(page);

  await seedLocalEvents(page, [
    {
      id: "e2e0000000000000000000002",
      content: { kind: "details", title: EVENT_TITLE, description: "" },
      schedule: {
        kind: "timed",
        start: "2026-04-24T15:00:00.000Z",
        end: "2026-04-24T16:00:00.000Z",
        timeZone: "UTC",
      },
      createdAt: "2026-04-24T10:00:00.000Z",
    },
  ]);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#mainGrid").waitFor({ state: "visible", timeout: 15000 });

  await openEventForEditingWithKeyboard(page, EVENT_TITLE);

  const form = page.getByRole("form");
  const startDate = form.getByTitle("Pick Start Date");
  await startDate.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".react-datepicker")).toBeVisible();
  await expect(
    page.locator("#sidebar").getByTestId("date-picker-contextual-hint"),
  ).toBeVisible();

  const endTime = form.getByRole("combobox", { name: "End time" });
  await expect(endTime).toBeVisible();
  await expect(endTime).toBeInViewport();

  // No always-on color keycap: Mod+6 is taught by the hold-Mod chips, and
  // the arrows/Enter keycaps appear once the picker has focus.
  const colorJump = form.locator("#event-form-color .ml-auto");
  await expect(colorJump.locator(".c-keycap").first()).toBeHidden();
  await form.getByRole("radio", { name: "Calendar default" }).focus();
  await expect(colorJump.locator(".c-keycap").first()).toBeVisible();
  await startDate.focus();

  await page.setViewportSize({ width: 1440, height: 960 });
  const sidebar = page.locator("#sidebar");
  await sidebar.evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect(form.getByPlaceholder("Title")).toBeInViewport();
  await expect(endTime).toBeInViewport();

  await sidebar.screenshot({
    path: test.info().outputPath("event-form-date-focused-no-overlap.png"),
  });
  await sidebar.screenshot({
    path: test.info().outputPath("event-form-schedule-color-keycaps.png"),
  });
  await sidebar.screenshot({
    path: testInfo.outputPath("event-form-schedule-color-keycaps.png"),
  });
});
