import { expect, test } from "@playwright/test";
import {
  ensureSidebarOpen,
  prepareCalendarPage,
} from "../utils/event-test-utils";

const expectNoHorizontalOverflow = async (
  page: import("@playwright/test").Page,
) => {
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth + 1,
      ),
    )
    .toBe(true);
};

test("week sidebar fits a 360px viewport without horizontal overflow", async ({
  page,
}) => {
  await prepareCalendarPage(page);
  await page.setViewportSize({ width: 360, height: 800 });
  // The sidebar opens at the default 1280px viewport and auto-collapses below
  // that breakpoint a moment after the resize. Opening it before the collapse
  // lands lets the collapse close it again.
  await expect(page.locator("#sidebar")).toBeHidden();
  await ensureSidebarOpen(page);
  await expect(page.locator("#sidebar")).toBeVisible();
  await expect(page.locator("#mainGrid")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("life sidebar fits a 360px viewport without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    localStorage.setItem("compass.onboarding.has-seen-life-view-intro", "true");
    localStorage.setItem(
      "compass.life.preferences",
      JSON.stringify({ birthDate: "1995-04-15", lifespan: 79 }),
    );
  });
  await page.goto("/life", { waitUntil: "domcontentloaded" });
  const open = page.getByRole("button", { name: "Open sidebar" });
  await open.click();
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  await expect(sidebar).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await sidebar.getByRole("button", { name: "Dismiss sidebar" }).click();
  await expect(open).toBeFocused();
});
