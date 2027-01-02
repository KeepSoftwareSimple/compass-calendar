import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });
test.use({ viewport: { width: 1600, height: 900 } });

test("walks the welcome flow with the mouse only", async ({
  page,
}, testInfo) => {
  testInfo.setTimeout(45_000);
  await page.goto("/week", { waitUntil: "domcontentloaded" });

  const welcomeDialog = page.getByRole("dialog", {
    name: "Welcome to Compass Calendar",
  });
  await expect(welcomeDialog).toBeVisible();
  await expect(welcomeDialog.getByText(/No clicks allowed/)).toHaveCount(0);

  await welcomeDialog.getByRole("button", { name: "How it works" }).click();
  await expect(
    welcomeDialog.getByRole("heading", { name: "How Compass Calendar works" }),
  ).toBeVisible();

  const faqQuestions = [
    "Who is Compass for?",
    "How is Compass different?",
    "Do I have to use the keyboard?",
    "Does it work with Google Calendar and Outlook?",
    "Where can I learn the shortcuts?",
    "Can I trust you?",
  ] as const;

  for (const question of faqQuestions) {
    const row = welcomeDialog.getByRole("button", { name: question });
    await row.click();
    await expect(row).toHaveAttribute("aria-expanded", "true");
  }

  await welcomeDialog.getByRole("button", { name: "Next" }).click();
  await expect(
    welcomeDialog.getByRole("heading", { name: "Let's get started" }),
  ).toBeVisible();

  await expect(
    welcomeDialog.getByRole("link", { name: "Pricing" }),
  ).toBeVisible();
  await expect(
    welcomeDialog.getByRole("link", { name: "Privacy" }),
  ).toBeVisible();
  await expect(
    welcomeDialog.getByRole("link", { name: "Terms" }),
  ).toBeVisible();
  await expect(
    welcomeDialog.getByRole("link", { name: "Practice the shortcuts" }),
  ).toHaveCount(0);

  await welcomeDialog
    .getByRole("button", { name: "Continue as guest" })
    .click();

  await expect(welcomeDialog).toHaveCount(0);
});
