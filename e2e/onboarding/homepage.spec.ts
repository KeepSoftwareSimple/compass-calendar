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

test("the terminal accepts real input, recalls history, and opens Block Party for a new guest", async ({
  page,
}) => {
  await page.goto("/start?utm_campaign=launch-test");
  await expect(page).toHaveURL(/\/\?utm_campaign=launch-test$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "COMPASS CALENDAR",
  );
  await expect(
    page.getByRole("link", { name: "Source on GitHub" }),
  ).toHaveAttribute("target", "_blank");
  const prompt = page.getByRole("textbox", { name: "Terminal command" });
  const output = page.getByRole("log", { name: "Terminal output" });
  await expect(page.getByRole("list", { name: "Thursday agenda" })).toHaveCount(
    0,
  );
  await expect(page.locator("#week-draft")).toBeHidden();
  await expect(page.getByRole("link", { name: "Open calendar" })).toBeVisible();
  await expect(
    page.getByText("Email me the desktop link"),
  ).toBeHidden();

  await expect(prompt).toBeFocused();
  await expect(page.getByText("0/3 complete")).toBeVisible();
  await expect(page.getByText("COMPASS / LANDING PAGE")).toBeVisible();
  const terminal = page.getByRole("main");
  await page.keyboard.down("Alt");
  await expect(terminal).toHaveAttribute("data-held-modifier", "alt");
  await expect(
    page.locator('#try-shortcut [data-modifier-token="alt"]'),
  ).toHaveCSS("color", "rgb(246, 243, 234)");
  await page.keyboard.up("Alt");
  await expect(terminal).not.toHaveAttribute("data-held-modifier", "alt");
  await expect(page.getByRole("button", { name: "Run 1130" })).toHaveAttribute(
    "aria-keyshortcuts",
    "Alt+1",
  );
  await expect(page.locator(".block-cursor")).toBeVisible();
  expect(
    await page.evaluate(
      async () => (await document.fonts.load("16px Rubik")).length,
    ),
  ).toBe(1);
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
  await expect(output).toContainText("compass:~$ 1130");
  await expect(output).toContainText("Draft placed at 11:30 AM.");
  await expect(page.locator("#week-draft")).toBeVisible();
  await expect(page.getByText("1/3 complete")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Move draft 15 minutes later" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Move draft to the next day" }),
  ).toBeHidden();
  const slot = page.locator("#week-draft");
  const before = await slot.boundingBox();
  await page.keyboard.down("Shift");
  await expect(terminal).toHaveAttribute("data-held-modifier", "shift");
  await expect(
    page.locator('[data-draft-key="ArrowDown"] [data-modifier-token="shift"]'),
  ).toHaveCSS("color", "rgb(246, 243, 234)");
  await page.keyboard.up("Shift");
  await prompt.press("Shift+ArrowDown");
  await expect(output).toContainText("Thu 11:45 AM.");
  const after = await slot.boundingBox();
  expect(after?.y).toBeGreaterThan(before!.y);
  await prompt.press("Shift+ArrowDown");
  await expect(output).toContainText("Noon, right on time.");
  await expect(page.getByText("2/3 complete")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Move draft 15 minutes later" }),
  ).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Move draft to the next day" }),
  ).toBeVisible();
  await prompt.press("Shift+ArrowRight");
  await expect(output).toContainText("Landed on Fri. Three shortcuts learned.");
  expect((await slot.boundingBox())?.x).toBeGreaterThan(before!.x);
  await expect(page.getByText("3/3 complete")).toBeVisible();
  await expect(page.getByText("Demo complete.", { exact: true })).toBeVisible();
  await expect(page.getByText(/nothing was saved|not saved/i)).toHaveCount(0);
  await expect(page.locator("#week-success-column")).toBeVisible();
  await expect(page.locator("#week-success-mark")).toBeVisible();
  await expect(page.getByRole("button", { name: "Replay" })).toBeVisible();
  await prompt.press("Alt+r");
  await expect(page.getByText("0/3 complete")).toBeVisible();
  await expect(page.locator("#week-success-column")).toBeHidden();
  await prompt.press("Alt+1");
  await expect(page.getByText("1/3 complete")).toBeVisible();
  await expect(output).not.toContainText("Three shortcuts learned");
  await prompt.press("Escape");
  await expect(output).toContainText("Draft discarded.");
  await expect(slot).toBeHidden();

  await prompt.press("ArrowUp");
  await expect(prompt).toHaveValue("1130");
  await prompt.press("ArrowDown");
  await expect(prompt).toHaveValue("");
  await prompt.fill("clear");
  await prompt.press("Enter");
  await expect(output).toBeEmpty();
  await expect(page.locator("#week-draft")).toBeHidden();
  await prompt.fill("coffee");
  await prompt.press("Enter");
  await expect(output).toContainText("compass: unknown command: coffee");
  await prompt.fill("help");
  await prompt.press("Enter");
  await expect(output).toContainText("open Compass Calendar");

  await expect(
    page.getByRole("link", { name: "Open calendar" }),
  ).toHaveAttribute("aria-keyshortcuts", "Alt+O");
  await prompt.press("Alt+o");
  await expect(page).toHaveURL(/\/week\?.*utm_campaign=launch-test/);
  const practice = page.getByRole("region", { name: "Shortcut practice" });
  await expect(practice).toBeVisible();
  await practice.getByRole("button", { name: "Start practicing" }).click();
  await expect(practice).toContainText("Task 1/12");
  await page.keyboard.press("c");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(practice).toContainText("Task 2/12");
});

test("returning guests bypass first-visit practice from the homepage", async ({
  page,
}) => {
  // Covers existing guests whose welcome was dismissed before this handoff
  // was added, even if they have not played Block Party.
  await page.addInitScript(() => {
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
  });

  await page.goto("/");
  await page.getByRole("link", { name: "Open calendar" }).click();
  await expect(page).toHaveURL(/\/week\?from=homepage/);
  await expect(
    page.getByRole("region", { name: "Timed events grid" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Shortcut practice" }),
  ).not.toBeVisible();
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
    isMobile: true,
  });

  test("a tap-through tour shows the keyboard flow without opening the keyboard", async ({
    page,
  }) => {
    await page.goto("/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await expect(
      page.getByRole("link", { name: "Open calendar" }),
    ).toBeHidden();

    const log = page.getByRole("log");
    await page.getByRole("button", { name: "Draft an event" }).tap();
    await expect(log).toContainText("compass:~$ 1130");
    await expect(log).toContainText("Draft placed at 11:30 AM.");
    await page.getByRole("button", { name: "Nudge it to noon" }).tap();
    await expect(log).toContainText("Noon, right on time.");
    await page.getByRole("button", { name: "Move it to Fri" }).tap();
    await expect(page.getByText("3/3 complete")).toBeVisible();
    await expect(page.locator("#week-success-mark")).toBeVisible();
    await expect(log).toContainText("Landed on Fri. That's Compass.");
    await expect(page.getByRole("button", { name: /Move it to/ })).toBeHidden();
    await expect(
      page.getByText("Email me the desktop link"),
    ).toBeFocused();
  });

  test("a visitor can email themselves the link without subscribing", async ({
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
    await page
      .getByText("Email me the desktop link", { exact: true })
      .tap();
    await expect(
      page.getByRole("checkbox", { name: /Compass updates/ }),
    ).not.toBeChecked();
    await page
      .getByRole("textbox", { name: "Your email" })
      .fill("visitor@example.com");
    await page.getByRole("button", { name: "Send me the link" }).tap();
    await expect(
      page.getByText("Check your inbox for the Compass link."),
    ).toBeVisible();
  });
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
