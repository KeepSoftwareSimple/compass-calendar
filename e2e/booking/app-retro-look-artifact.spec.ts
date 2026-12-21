import { expect, type Page, test } from "@playwright/test";
import { prepareSignedInBookingSettingsPage } from "./booking-harness";

/**
 * Screenshots of the app surfaces that share the landing pages' retro look:
 * the command palette, Settings > Meeting (top and More options) and the
 * standalone Meet app, on desktop and phone, light and dark.
 */

const shot = (page: Page, name: string) =>
  page.screenshot({ path: test.info().outputPath(`${name}.png`) });

const setTheme = (page: Page, theme: "light-beach" | "dark-abyss") =>
  page.evaluate((next) => {
    document.documentElement.setAttribute("data-theme", next);
  }, theme);

for (const theme of ["light-beach", "dark-abyss"] as const) {
  test(`artifact: command palette and meeting settings (${theme})`, {
    tag: "@artifact",
  }, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await prepareSignedInBookingSettingsPage(page, { openSettings: false });
    await setTheme(page, theme);

    await page.keyboard.press("ControlOrMeta+k");
    await expect(
      page.getByRole("textbox", { name: "Command palette search" }),
    ).toBeVisible();
    await shot(page, `palette-${theme}`);
    await page.keyboard.press("Escape");
    await shot(page, `week-${theme}`);

    await page.keyboard.press("ControlOrMeta+Comma");
    const settingsDialog = page.getByRole("dialog", { name: "Settings" });
    await expect(settingsDialog).toBeVisible();
    await shot(page, `settings-accounts-${theme}`);
    await page.evaluate(() => {
      document
        .querySelector<HTMLElement>('[data-settings-shortcut="nav-booking"]')
        ?.click();
    });
    await expect(
      settingsDialog.getByRole("switch", { name: "Meeting page" }),
    ).toBeVisible({ timeout: 15000 });
    await shot(page, `settings-meeting-top-${theme}`);

    await settingsDialog.getByText("More options", { exact: true }).click();
    await settingsDialog
      .getByRole("spinbutton", { name: "Minimum notice (hours)" })
      .scrollIntoViewIfNeeded();
    await shot(page, `settings-meeting-more-${theme}`);
  });
}

test("artifact: standalone Meet app on desktop and phone", {
  tag: "@artifact",
}, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareSignedInBookingSettingsPage(page, { standalone: true });
  await shot(page, "meet-app-desktop");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await shot(page, "meet-app-phone");
  await page.getByText("More options", { exact: true }).click();
  await page
    .getByRole("spinbutton", { name: "Minimum notice (hours)" })
    .scrollIntoViewIfNeeded();
  await shot(page, "meet-app-phone-more");
});
