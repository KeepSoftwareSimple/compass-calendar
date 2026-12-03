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

test("the terminal accepts real input, recalls history, and opens the guest calendar", async ({
  page,
}) => {
  await page.goto("/start?utm_campaign=launch-test");
  await expect(page).toHaveURL(/\/\?utm_campaign=launch-test$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Compass Calendar",
  );
  await expect(
    page.getByRole("link", { name: "Source on GitHub" }),
  ).toHaveAttribute("target", "_blank");
  const prompt = page.getByRole("textbox", { name: "Terminal command" });
  const output = page.getByRole("log", { name: "Terminal output" });
  const agenda = page.getByRole("list", { name: "Thursday agenda" });
  const draft = agenda.getByText("Untitled event", { exact: false });
  await expect(draft).toBeHidden();
  await expect(page.locator("#week-draft")).toBeHidden();
  await expect(page.getByRole("link", { name: "Open calendar" })).toBeVisible();

  await expect(prompt).toBeFocused();
  expect(
    await page.evaluate(
      async () => (await document.fonts.load("23px VT323")).length,
    ),
  ).toBe(1);
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(243, 238, 226)",
  );
  await page.keyboard.type("1130");
  await prompt.press("Enter");
  await expect(output).toContainText("~ $ 1130");
  await expect(output).toContainText(
    "11:30 AM: event draft opened. Nothing saved.",
  );
  await expect(agenda.getByText("11:30", { exact: true })).toBeVisible();
  await expect(draft).toBeVisible();
  await expect(page.locator("#week-draft")).toBeVisible();
  await expect(agenda.getByText("Design review")).toBeVisible();

  await prompt.press("ArrowUp");
  await expect(prompt).toHaveValue("1130");
  await prompt.press("ArrowDown");
  await expect(prompt).toHaveValue("");
  await prompt.fill("clear");
  await prompt.press("Enter");
  await expect(output).toBeEmpty();
  await expect(draft).toBeHidden();
  await expect(page.locator("#week-draft")).toBeHidden();
  await prompt.fill("coffee");
  await prompt.press("Enter");
  await expect(output).toContainText("compass: unknown command: coffee");
  await prompt.fill("help");
  await prompt.press("Enter");
  await expect(output).toContainText("open Compass Calendar");

  await prompt.fill("open");
  await prompt.press("Enter");
  await expect(page).toHaveURL(/\/week\?.*utm_campaign=launch-test/);
  await expect(
    page.getByRole("complementary", { name: "Create your first event" }),
  ).toBeVisible();
});

test("the demo can be run at 320px by touch without opening the keyboard", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    await page.goto("http://localhost:9150/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await page.getByRole("button", { name: "Run 1130" }).tap();
    await expect(page.getByRole("log")).toContainText(
      "11:30 AM: event draft opened.",
    );
    await expect(
      page.getByRole("textbox", { name: "Terminal command" }),
    ).not.toBeFocused();
    await expect(
      page.getByRole("link", { name: "Open calendar" }),
    ).toBeVisible();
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
    page.getByRole("textbox", { name: "Terminal command" }),
  ).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Create an account" }),
  ).toHaveAttribute("href", /auth=signup/);
  await expect(
    page.getByRole("link", { name: "Open calendar" }),
  ).toHaveAttribute("href", /\/week\?/);
});
