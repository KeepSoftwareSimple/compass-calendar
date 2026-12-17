import { expect, test } from "@playwright/test";
import {
  expectTimedEventVisible,
  fillTitleAndSaveEventForm,
} from "../utils/event-test-utils";

// Most E2E coverage skips onboarding to keep the calendar tests focused. This
// spec deliberately starts with empty browser storage so a new user's path is
// exercised end to end. Shortcut Showcase itself is covered in
// shortcut-showcase.spec.ts — here the no-account path is the focus, so
// sample events and create persistence get the attention.
test.use({ storageState: { cookies: [], origins: [] } });
test.use({ viewport: { width: 1600, height: 900 } });

test("welcomes a first-time user and seeds sample events", async ({
  page,
}, testInfo) => {
  // The added first-event-prompt assertions wait out its 4s celebration
  // before the reload, on top of the seeding + create + reload this test
  // already did.
  testInfo.setTimeout(45_000);
  await page.goto("/week", { waitUntil: "domcontentloaded" });

  const welcomeDialog = page.getByRole("dialog", {
    name: "Welcome to Compass Calendar",
  });
  await expect(welcomeDialog).toBeVisible();

  await welcomeDialog
    .getByRole("button", { name: "Open guest calendar" })
    .click();
  await expect(welcomeDialog).toBeHidden();
  await expect(
    page.getByRole("region", { name: "Shortcut practice" }),
  ).toHaveCount(0);

  const clearSamples = page.getByRole("button", { name: "Clear samples" });
  const sample = page.getByRole("button", {
    name: /Sample Timed event: Try Compass/i,
  });
  await expect(clearSamples).toBeVisible();
  await expect(sample).toBeVisible();
  await sample.click();
  const sampleTitleInput = page
    .getByRole("form")
    .getByRole("textbox", { name: "Title" });
  await expect(sampleTitleInput).toHaveValue("Try Compass");
  await page.keyboard.press("Escape");
  await expect(sampleTitleInput).toBeHidden();

  const prompt = page.getByRole("complementary", {
    name: "Create your first event",
  });
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Add event" }).click();
  const title = "First guest event";
  const titleInput = page
    .getByRole("form")
    .getByRole("textbox", { name: "Title" });
  await expect(titleInput).toBeVisible();
  await expect(titleInput).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(titleInput).toBeHidden();
  await expect(prompt).toBeVisible();

  await prompt.getByRole("button", { name: "Add event" }).click();
  await fillTitleAndSaveEventForm(page, title);
  await expect(prompt).toContainText("It's on the calendar.");
  await expect(prompt).toBeHidden();

  await clearSamples.click();
  await expect(sample).toHaveCount(0);
  await expectTimedEventVisible(page, title);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(welcomeDialog).toBeHidden();
  await expect(
    page.getByRole("region", { name: "Shortcut practice" }),
  ).toHaveCount(0);
  await expectTimedEventVisible(page, title);
  // Completion persisted across the reload; the prompt does not come back.
  await expect(
    page.getByRole("complementary", { name: "Create your first event" }),
  ).toHaveCount(0);
});
