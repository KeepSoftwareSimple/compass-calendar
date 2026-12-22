import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "../utils/axe-assertion";
import path from "node:path";

const HEADING = "Think in your BuJo. Schedule in Compass.";

test.use({
  storageState: { cookies: [], origins: [] },
  reducedMotion: "reduce",
});

test("the BuJo landing page renders key sections and CTAs", async ({
  page,
}) => {
  await page.goto("/for/bujo", { waitUntil: "domcontentloaded" });

  await expect(
    page.getByRole("heading", { level: 1, name: HEADING }),
  ).toBeVisible();
  await expect(page).toHaveTitle(/Google Calendar Alternative for BuJo/i);
  await expect(
    page.getByRole("heading", { name: "How Compass compares" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Built by a Bullet Journalist" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open the calendar" }).first(),
  ).toHaveAttribute("href", /from=bujo/);
  await expect(page.locator(".bujo-disclaimer")).toContainText(
    /not affiliated with or endorsed by Bullet Journal/i,
  );
  await expectNoAxeViolations(page);
});

test("new guests skip the welcome modal when opening from the BuJo landing", async ({
  page,
}) => {
  await page.goto("/for/bujo", { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Open the calendar" }).first().click();
  await expect(page).toHaveURL(/from=bujo/);
  await expect(
    page.getByRole("dialog", { name: "Welcome to Compass Calendar" }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("region", { name: "Timed events grid" }),
  ).toBeVisible();
});

test("the BuJo masthead links to /for and the Calendar product page", async ({
  page,
}) => {
  await page.goto("/for/bujo", { waitUntil: "domcontentloaded" });
  const path = page.getByRole("navigation", { name: "Breadcrumb" });

  const compass = path.getByRole("button", { name: /COMPASS/i });
  await expect(compass).toBeVisible();
  await compass.click();
  await page.getByRole("menuitem", { name: "Compass Calendar" }).click();
  await expect(page).toHaveURL("/calendar");

  await page.goto("/for/bujo", { waitUntil: "domcontentloaded" });
  const pathAfterCalendar = page.getByRole("navigation", {
    name: "Breadcrumb",
  });
  await pathAfterCalendar
    .getByRole("link", { name: "For", exact: true })
    .click();

  await expect(page).toHaveURL(/\/for$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Who Compass is for" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "bujo/" })).toHaveAttribute(
    "href",
    "/for/bujo",
  );
  await expectNoAxeViolations(page);
});

test("@artifact bujo landing screenshots", async ({ page }) => {
  await page.goto("/for/bujo", { waitUntil: "networkidle" });
  const out = "/opt/cursor/artifacts";

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({
    path: path.join(out, "bujo-landing-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: path.join(out, "bujo-landing-mobile.png"),
    fullPage: true,
  });
});
