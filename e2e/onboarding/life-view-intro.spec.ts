import { expect, test } from "@playwright/test";
import { join } from "node:path";

// Other life/navigation specs seed HAS_SEEN_LIFE_VIEW_INTRO so grid probes do not match the intro title.

test.use({ storageState: { cookies: [], origins: [] } });
test.use({ viewport: { width: 1600, height: 900 } });

test("asks a new visitor for a birth date, then shows the intro once", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
    localStorage.setItem(
      "compass.onboarding.has-seen-shortcut-showcase",
      "true",
    );
    localStorage.setItem("compass.onboarding.first-event-done", "dismissed");
  });

  await page.goto("/life", { waitUntil: "domcontentloaded" });

  const intro = page.getByRole("dialog", { name: "Life view" });
  await expect(intro).toBeVisible();
  await expect(intro.getByText(/grid of weeks/i)).toBeVisible();

  await page.screenshot({
    path: join(testInfo.outputDir, "life-view-intro-modal.png"),
    fullPage: true,
  });

  const birthDate = intro.getByRole("textbox", { name: "When were you born?" });
  await expect(birthDate).toBeFocused();
  const pirate = intro.getByRole("button", {
    name: "A quote from Oliver Burkeman",
  });
  const quote = page
    .getByRole("tooltip")
    .filter({ hasText: "neglect the right things" });
  await expect(quote).toBeHidden();
  await pirate.hover();
  await expect(quote).toBeVisible();
  await birthDate.hover();
  await expect(quote).toBeHidden();
  await birthDate.press("Shift+Tab");
  await expect(pirate).toBeFocused();
  await expect(quote).toBeVisible();
  await pirate.press("Tab");
  await birthDate.fill("Apr 15, 1995");
  await birthDate.press("Enter");
  await expect(intro).toBeHidden();
  await expect(page.getByText(/weeks lived/)).toBeVisible();

  await page.goto("/life", { waitUntil: "domcontentloaded" });
  await expect(intro).toBeHidden();

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(intro).toBeHidden();

  await page.evaluate(() => {
    localStorage.removeItem("compass.onboarding.has-seen-life-view-intro");
  });
  await page.goto("/life", { waitUntil: "domcontentloaded" });
  await expect(intro).toBeVisible();
  // With a birth date saved, the intro is only an explanation.
  await expect(intro.getByRole("button", { name: "Got it" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(intro).toBeHidden();
  await page.goto("/life", { waitUntil: "domcontentloaded" });
  await expect(intro).toBeHidden();
});

test("a random birth date fills the grid, and Escape without one leaves Life", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
    localStorage.setItem(
      "compass.onboarding.has-seen-shortcut-showcase",
      "true",
    );
    localStorage.setItem("compass.onboarding.first-event-done", "dismissed");
  });

  await page.goto("/life", { waitUntil: "domcontentloaded" });
  const intro = page.getByRole("dialog", { name: "Life view" });
  await expect(intro).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/week/);

  await page.goto("/life", { waitUntil: "domcontentloaded" });
  await expect(intro).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(
    intro.getByRole("button", { name: "Use a random birth date" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(intro).toBeHidden();
  await expect(page.getByText(/weeks lived/)).toBeVisible();
});
