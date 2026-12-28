import { expect, test } from "@playwright/test";

/**
 * Regression: the anonymous-calendar row exposes a button whose accessible
 * name contains "Sign up" as a substring. Playwright's default name match is
 * substring-based, so the email signup submit must use `exact: true`.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test("email signup submit is unique while the anonymous save nudge is visible", async ({
  page,
  baseURL,
}) => {
  await page.goto("/week", { waitUntil: "domcontentloaded" });
  await page
    .getByRole("dialog", { name: "Welcome to Compass Calendar" })
    .getByRole("button", { name: "Open guest calendar" })
    .click();
  await expect(
    page.getByRole("button", {
      name: "On this device only. Sign up free to save this calendar",
    }),
  ).toBeVisible();

  await page.goto(`${baseURL}/week?auth=signup`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByLabel("Name")).toBeVisible();

  await expect(page.getByRole("button", { name: "Sign up" })).toHaveCount(2);
  await expect(
    page.getByRole("button", { name: "Sign up", exact: true }),
  ).toHaveCount(1);
});
