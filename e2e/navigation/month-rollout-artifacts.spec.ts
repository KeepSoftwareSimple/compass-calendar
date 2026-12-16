import { expect, test } from "@playwright/test";
import { dismissOnboardingBeforeBoot } from "../utils/event-test-utils";

const ARTIFACT_DIR = "/opt/cursor/artifacts";
const PREFIX = process.env.MONTH_ROLLOUT_CAPTURE_PREFIX ?? "after";
const DEMO_CLOCK = "2026-12-16T12:00:00-05:00";

async function bootDecemberDemoMonth(page: import("@playwright/test").Page) {
  await dismissOnboardingBeforeBoot(page, {
    calendarTimeZone: "America/New_York",
  });
  await page.clock.install({ time: DEMO_CLOCK });
  await page.goto("/month/2026-12", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () =>
      localStorage.getItem("compass.migration.demo-data-seed-v2") ===
      "completed",
  );
  await expect(
    page.getByRole("grid", { name: "December 2026 calendar" }),
  ).toBeVisible();
}

test.describe("month rollout evidence", { tag: "@artifact" }, () => {
  test("1280 agenda focus with demo sample events", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/month/2026-12-17", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () =>
        localStorage.getItem("compass.migration.demo-data-seed-v2") ===
        "completed",
    );
    const cell = page.getByRole("gridcell", {
      name: /December 17, 2026/,
    });
    await cell.focus();
    await page.keyboard.press("Space");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await expect(agenda).toBeVisible();
    await page.keyboard.press("2");
    const focused = agenda.getByRole("button", { name: /2.*Team sync/i });
    await expect(focused).toHaveAttribute("aria-current", "true");
    await page.screenshot({
      path: `${ARTIFACT_DIR}/${PREFIX}-month-agenda-focus-1280.png`,
      animations: "disabled",
    });
  });

  test("1280 grid shows distinct demo event colors", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await bootDecemberDemoMonth(page);
    const grid = page.getByRole("grid", { name: "December 2026 calendar" });
    const monday = grid.getByRole("gridcell", { name: /December 15, 2026/ });
    const wednesday = grid.getByRole("gridcell", {
      name: /December 17, 2026/,
    });
    await expect(monday.getByRole("button", { name: /Gym/i })).toBeVisible();
    await expect(
      wednesday.getByRole("button", { name: /Team sync/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${ARTIFACT_DIR}/${PREFIX}-month-grid-colors-1280.png`,
      animations: "disabled",
    });
  });

  test("390px month density with demo events", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await bootDecemberDemoMonth(page);
    await expect(
      page.getByRole("gridcell", { name: /December 16, 2026/ }),
    ).toBeVisible();
    await page.screenshot({
      path: `${ARTIFACT_DIR}/${PREFIX}-month-mobile-390.png`,
      animations: "disabled",
    });
    const busyDay = page.getByRole("gridcell", {
      name: /December 15, 2026/,
    });
    const title = busyDay.getByText("Gym", { exact: true });
    if (PREFIX === "after") await expect(title).toBeVisible();
    await busyDay.screenshot({
      path: `${ARTIFACT_DIR}/${PREFIX}-month-mobile-390-cell.png`,
    });
  });
});
