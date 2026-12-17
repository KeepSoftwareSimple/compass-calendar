import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("homepage → Calendar product → usable guest week", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Open Calendar", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Learn about Compass Calendar" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Plan your week from the keyboard" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Try Calendar as a guest" })
    .last()
    .click();
  await expect(page).toHaveURL(/\/week(?:\?|$)/);
  await expect(
    page.getByRole("region", { name: "Timed events grid" }),
  ).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Welcome to Compass Calendar" }),
  ).toBeHidden();
});

test("Meet bottom CTA opens the no-card setup wizard", async ({ page }) => {
  await page.goto("/meet");
  await expect(
    page.getByText("One link, unlimited bookings. No card or trial."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Get started free" }).last().click();

  const setup = page.getByRole("dialog", { name: "Settings" });
  await expect(setup.getByText(/^Step 1 of \d+$/)).toBeVisible();
  await expect(setup.getByLabel("Page address")).toHaveValue(/^[a-z0-9-]+$/);
});

test("Meet pricing and bottom action fit a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/meet");
  await expect(page.getByRole("table")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Get started free" }).last(),
  ).toHaveAttribute("href", "/?meetingSetup=1");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
