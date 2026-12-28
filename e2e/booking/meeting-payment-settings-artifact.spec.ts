import { expect, type Page, test } from "@playwright/test";
import { prepareSignedInBookingSettingsPage } from "./booking-harness";

/**
 * Screenshots of the host's Pay to book settings with one free and one paid
 * meeting type, on desktop and phone, for layout review in PRs.
 */

const shot = (page: Page, name: string) =>
  page.screenshot({
    path: test.info().outputPath(`${name}.png`),
    fullPage: true,
  });

for (const viewport of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "phone", width: 390, height: 844 },
] as const) {
  test(`artifact: pay to book settings (${viewport.name})`, {
    tag: "@artifact",
  }, async ({ page }) => {
    await page.setViewportSize(viewport);
    await prepareSignedInBookingSettingsPage(page, {
      standalone: true,
      billing: "pro",
      payments: "ready",
      meetingTypes: [
        { id: "default", label: "30 min meeting", durationMinutes: 30 },
        { id: "consult", label: "Technical consultation", durationMinutes: 60 },
      ],
    });
    const main = page.getByRole("main");
    await main.getByLabel("Technical consultation price (USD)").fill("75.00");
    await expect(
      main.getByLabel("Technical consultation cancellation policy"),
    ).toBeVisible();
    await page.waitForTimeout(300);
    await shot(page, `pay-to-book-${viewport.name}`);
  });
}
