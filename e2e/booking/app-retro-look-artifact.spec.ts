import { expect, type Locator, type Page, test } from "@playwright/test";
import { openCommandPaletteWithKeyboard } from "../utils/event-test-utils";
import { prepareSignedInBookingSettingsPage } from "./booking-harness";

/**
 * Screenshots of the app surfaces that share the landing pages' retro look:
 * the command palette, Settings > Meeting (top and More options) and the
 * standalone Meet app, on desktop and phone, light and dark.
 */

const shot = (page: Page, name: string) =>
  page.screenshot({ path: test.info().outputPath(`${name}.png`) });

const shotOf = (locator: Locator, name: string) =>
  locator.screenshot({ path: test.info().outputPath(`${name}.png`) });

const setTheme = (page: Page, theme: "light-beach" | "dark-abyss") =>
  page.evaluate((next) => {
    document.documentElement.setAttribute("data-theme", next);
  }, theme);

const minimumNotice = (scope: Page | Locator) =>
  scope.getByRole("spinbutton", { name: "Minimum notice (hours)" });

for (const theme of ["light-beach", "dark-abyss"] as const) {
  test(`artifact: command palette and meeting settings (${theme})`, {
    tag: "@artifact",
  }, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await prepareSignedInBookingSettingsPage(page, { openSettings: false });
    await setTheme(page, theme);
    await shot(page, `week-${theme}`);

    await openCommandPaletteWithKeyboard(page);
    await page.waitForTimeout(400);
    await shot(page, `palette-${theme}`);
    await page.keyboard.press("Escape");

    await page.keyboard.press("ControlOrMeta+Comma");
    const settingsDialog = page.getByRole("dialog", { name: "Settings" });
    await expect(settingsDialog).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, `settings-accounts-${theme}`);
    await page.evaluate(() => {
      document
        .querySelector<HTMLElement>('[data-settings-shortcut="nav-booking"]')
        ?.click();
    });
    await expect(
      settingsDialog.getByRole("switch", { name: "Meeting page" }),
    ).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(500);
    await shot(page, `settings-meeting-top-${theme}`);

    await settingsDialog.getByText("More options", { exact: true }).click();
    await minimumNotice(settingsDialog).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await shot(page, `settings-meeting-more-${theme}`);
    const metrics = await settingsDialog.evaluate((dialog) => {
      const scroller = dialog.querySelector<HTMLElement>(
        ":scope > .overflow-y-auto",
      );
      const save = [...dialog.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Save changes"),
      );
      const bar = save?.closest(".sticky");
      const fieldset = bar?.closest("fieldset");
      const rect = (el: Element | null | undefined) => {
        const r = el?.getBoundingClientRect();
        return r ? `${Math.round(r.top)}-${Math.round(r.bottom)}` : "none";
      };
      return {
        dialog: rect(dialog),
        scroller: rect(scroller),
        scrollTop: scroller?.scrollTop,
        scrollHeight: scroller?.scrollHeight,
        clientHeight: scroller?.clientHeight,
        bar: rect(bar),
        fieldset: rect(fieldset),
        next: rect(fieldset?.nextElementSibling),
        scrollerPad: scroller ? getComputedStyle(scroller).paddingBottom : "",
      };
    });
    console.log(`METRICS ${theme} ${JSON.stringify(metrics)}`);
    await settingsDialog.evaluate((dialog) => {
      const scroller = dialog.querySelector<HTMLElement>(
        ":scope > .overflow-y-auto",
      );
      if (scroller) scroller.scrollTop = 100_000;
    });
    await page.waitForTimeout(400);
    await shot(page, `settings-meeting-bottom-${theme}`);
  });
}

test("artifact: standalone Meet app on desktop and phone", {
  tag: "@artifact",
}, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareSignedInBookingSettingsPage(page, { standalone: true });
  const main = page.getByRole("main");
  await expect(
    main.getByRole("textbox", { name: "Meeting link" }),
  ).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(500);
  await shot(page, "meet-app-desktop");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await shot(page, "meet-app-phone");
  await main.getByText("More options", { exact: true }).click();
  await minimumNotice(main).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(500);
  await shot(page, "meet-app-phone-more");
  await page.mouse.wheel(0, 5000);
  await page.waitForTimeout(500);
  await shot(page, "meet-app-phone-bottom");
});
