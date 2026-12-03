import { expect, test } from "@playwright/test";

test.use({
  storageState: { cookies: [], origins: [] },
  reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
    route.abort(),
  );
});

test("the terminal schedules one task with the keyboard and keeps guest entry available", async ({
  page,
}) => {
  await page.goto("/start?utm_campaign=launch-test");
  await expect(page).toHaveURL(/\/\?utm_campaign=launch-test$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Make room for the work you care about.",
  );
  await expect(
    page.getByRole("link", { name: "Source on GitHub" }),
  ).toHaveAttribute("target", "_blank");

  const command = page.getByRole("button", { name: "Make time to write" });
  const calendar = page.getByRole("region", { name: "Your week" });
  const draft = calendar.getByText("Write the first draft", { exact: true });
  const tryCompass = page.getByRole("link", { name: "Try Compass" });
  await expect(tryCompass).toBeVisible();
  await expect(draft.filter({ visible: true })).toHaveCount(1);
  await expect(
    calendar.getByText("Unscheduled", { exact: true }),
  ).toBeVisible();

  await command.press("Enter");
  await expect(calendar.getByRole("status")).toHaveText(
    "Thursday, 10–11 AM. Time to write.",
  );
  await expect(calendar.getByText("All tasks scheduled")).toBeVisible();
  await expect(draft.filter({ visible: true })).toHaveCount(1);
  await expect(calendar.getByText("Standup", { exact: true })).toBeVisible();
  await expect(
    calendar.getByText("Client call", { exact: true }),
  ).toBeVisible();
  await expect(calendar.getByText("Lunch", { exact: true })).toBeVisible();
  await expect(tryCompass).toBeVisible();

  await page.getByRole("button", { name: "Replay" }).click();
  await expect(command).toBeFocused();
  await expect(
    calendar.getByText("Unscheduled", { exact: true }),
  ).toBeVisible();

  await tryCompass.click();
  await expect(page).toHaveURL(/\/week\?.*utm_campaign=launch-test/);
  await expect(
    page.getByRole("complementary", { name: "Create your first event" }),
  ).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.getByText("It's on the calendar.")).toBeVisible();
});

test("the mobile layout fits at 320px and the demo works by touch", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "no-preference",
  });
  try {
    const page = await context.newPage();
    await page.goto("http://localhost:9150/");
    await expect(
      page.getByRole("link", { name: "Try Compass" }),
    ).toBeInViewport();
    await expect(page.getByText("Enter", { exact: true })).toBeHidden();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await page.getByRole("button", { name: "Make time to write" }).tap();
    await expect(
      page.getByRole("region", { name: "Your week" }).getByRole("status"),
    ).toHaveText("Thursday, 10–11 AM. Time to write.");
    await expect(
      page.getByRole("link", { name: "Try Compass" }),
    ).toBeInViewport();
  } finally {
    await context.close();
  }
});

test("a visitor can request a desktop reminder without subscribing", async ({
  page,
}) => {
  await page.route("**/api/landing/desktop-reminder", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      email: "visitor@example.com",
      updates: false,
    });
    await route.fulfill({ json: { ok: true, updatesSubscribed: false } });
  });

  await page.goto("/");
  await page.getByText("Email me the desktop link", { exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: /Compass updates/ }),
  ).not.toBeChecked();
  await page
    .getByRole("textbox", { name: "Your email" })
    .fill("visitor@example.com");
  await page.getByRole("button", { name: "Send me the link" }).click();
  await expect(
    page.getByText("Check your inbox for the Compass link."),
  ).toBeVisible();
});

test("the promise, signup and guest entry work without page scripts", async ({
  page,
}) => {
  await page.route("**/start/journey.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Make time to write" }),
  ).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Create an account" }),
  ).toHaveAttribute("href", /auth=signup/);
  await expect(page.getByRole("link", { name: "Try Compass" })).toHaveAttribute(
    "href",
    /\/week\?/,
  );
});
