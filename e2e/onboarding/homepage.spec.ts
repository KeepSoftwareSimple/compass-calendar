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

test("the week backdrop shows through the homepage on desktop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator(".week-backdrop")).toBeVisible();
  await expect(page.locator(".site")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(page.locator(".site")).not.toHaveCSS(
    "background-color",
    "rgb(243, 238, 226)",
  );
  const stack = await page.evaluate(() => {
    const site = document.querySelector(".site");
    if (!site) return [];
    const x = window.innerWidth - 120;
    const y = 280;
    return document.elementsFromPoint(x, y).map((el) => el.className);
  });
  expect(stack[0]).toBe("site");
});

test("the desktop pitch, CTA, and optional terminal stay in one column", async ({
  page,
}) => {
  await page.goto("/");
  const heading = page.getByRole("heading", {
    level: 1,
    name: "Your calendar, without the clicking.",
  });
  const cta = page.getByRole("link", { name: "Open calendar" });
  const terminal = page.getByRole("region", { name: "Optional terminal" });

  for (const size of [
    { width: 2047, height: 1327 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(size);
    const [title, button, panel] = await Promise.all([
      heading.boundingBox(),
      cta.boundingBox(),
      terminal.boundingBox(),
    ]);
    if (!title || !button || !panel) {
      throw new Error("The desktop pitch, CTA, and terminal must be visible");
    }
    expect(title.x).toBeCloseTo(panel.x, 0);
    expect(button.x).toBeCloseTo(panel.x, 0);
    expect(title.y + title.height).toBeLessThan(button.y);
    expect(button.y + button.height).toBeLessThan(panel.y);
  }
});

test("Tab completes terminal commands without auto-running them", async ({
  page,
}) => {
  await page.goto("/");
  const prompt = page.getByRole("textbox", { name: "Terminal command" });
  const output = page.getByRole("log", { name: "Terminal output" });

  await prompt.focus();
  await expect(prompt).toHaveValue("");
  await expect(output).toBeEmpty();
  await page.keyboard.press("Enter");
  await expect(output).toHaveText("compass:~$");

  for (const command of ["help", "about", "stats", "open"]) {
    await page.keyboard.press("Tab");
    await expect(prompt).toBeFocused();
    await expect(prompt).toHaveValue(command);
    await expect(output).toHaveText("compass:~$");
  }
  await page.keyboard.press("Tab");
  await expect(prompt).not.toBeFocused();
  await prompt.focus();

  await prompt.fill("ab");
  await page.keyboard.press("Tab");
  await expect(prompt).toHaveValue("about");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await expect(prompt).not.toBeFocused();
  await prompt.focus();
  await page.keyboard.press("Enter");
  await expect(output).toContainText("compass - a keyboard calendar");
});

test("the terminal recalls history and opens shortcut practice for a new guest", async ({
  page,
}) => {
  await page.goto("/start?utm_campaign=launch-test");
  await expect(page).toHaveURL(/\/\?utm_campaign=launch-test$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your calendar, without the clicking.",
  );
  await expect(page.locator(".desktop-demo .value-points")).toContainText(
    "No signup to try it; events stay in your browser.",
  );
  await expect(page.getByRole("link", { name: "src" })).toHaveAttribute(
    "target",
    "_blank",
  );
  await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute(
    "href",
    /auth=login.*utm_campaign=launch-test/,
  );
  const prompt = page.getByRole("textbox", { name: "Terminal command" });
  const output = page.getByRole("log", { name: "Terminal output" });
  await expect(page.getByRole("link", { name: "Open calendar" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send me the desktop link" }),
  ).toBeHidden();
  await expect(page.getByText("Choose your adventure")).toHaveCount(0);
  await expect(page.getByText("0/3 complete")).toHaveCount(0);

  const masthead = page.getByRole("banner");
  await expect(masthead).toContainText(/\bCOMPASS\b/, { useInnerText: true });
  await expect(
    masthead.getByText("LANDING PAGE", { exact: true }),
  ).toBeVisible();

  await prompt.fill("about");
  await prompt.press("Enter");
  await expect(output).toContainText("compass - a keyboard calendar");
  await expect(output).toContainText("Microsoft Calendar");
  await prompt.fill("pricing");
  await prompt.press("Enter");
  await expect(output).toContainText("$7.99/mo");
  const pricingLink = output.getByRole("link", {
    name: "compasscalendar.com/pricing",
  });
  await expect(pricingLink).toHaveAttribute("href", "/pricing");
  await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute(
    "aria-keyshortcuts",
    "Alt+L",
  );
  await page.keyboard.down("Alt");
  await expect(page.getByRole("main")).toHaveAttribute(
    "data-held-modifier",
    "alt",
  );
  await page.keyboard.up("Alt");
  await prompt.fill("opne");
  await prompt.press("Enter");
  await expect(output).toContainText(
    "compass: opne: command not found. Did you mean open?",
  );
  await prompt.fill("whoami");
  await prompt.press("Enter");
  await expect(output.getByText("guest", { exact: true })).toBeVisible();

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

  await prompt.press("ArrowUp");
  await expect(prompt).toHaveValue("whoami");
  await prompt.press("ArrowDown");
  await expect(prompt).toHaveValue("");
  await prompt.fill("clear");
  await prompt.press("Enter");
  await expect(output).toBeEmpty();
  await prompt.fill("half a comm");
  await prompt.press("Control+c");
  await expect(output).toContainText("compass:~$ half a comm^C");
  await expect(prompt).toHaveValue("");
  await prompt.press("Control+l");
  await expect(output).toBeEmpty();
  await prompt.fill("coffee");
  await prompt.press("Enter");
  await expect(output).toContainText("compass: coffee: command not found");
  await prompt.fill("help");
  await prompt.press("Enter");
  await expect(output).toContainText("stats        Compass by the numbers");
  await expect(output).not.toContainText("demo");
  await expect(output).toContainText("open         open Compass Calendar");

  await expect(
    page.getByRole("link", { name: "Open calendar" }),
  ).toHaveAttribute("aria-keyshortcuts", "Alt+C");
  await prompt.press("Alt+c");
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

test("stats command shows signups, events, and days since first code", async ({
  page,
}) => {
  await page.route("**/api/public/stats", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ signups: 1204, events: 98_765 }),
    }),
  );
  await page.goto("/");
  const prompt = page.getByRole("textbox", { name: "Terminal command" });
  const output = page.getByRole("log", { name: "Terminal output" });
  await prompt.fill("stats");
  await prompt.press("Enter");
  await expect(output).toContainText("1,204 people have signed up for Compass");
  await expect(output).toContainText("98,765 events processed by Compass");
  await expect(output).toContainText(
    "days since the first line of code (Feb 1, 2021)",
  );
});

test("stat tab completion cycles status and stats without collision", async ({
  page,
}) => {
  // This exercises command dispatch, not a live status feed.
  await page.route("**/index.json", (route) => route.abort());
  await page.route("**/api/public/stats", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ signups: 42, events: 100 }),
    }),
  );
  await page.goto("/");
  const prompt = page.getByRole("textbox", { name: "Terminal command" });
  const output = page.getByRole("log", { name: "Terminal output" });
  await prompt.fill("stat");
  await page.keyboard.press("Tab");
  await expect(prompt).toHaveValue("status");
  await page.keyboard.press("Tab");
  await expect(prompt).toHaveValue("stats");
  await prompt.press("Enter");
  await expect(output).toContainText("42 people have signed up for Compass");
  await prompt.fill("status");
  await prompt.press("Enter");
  await expect(output).toContainText("Live status unavailable.");
});

test("new guests skip the welcome modal when opening with from=homepage", async ({
  page,
}) => {
  await page.goto(
    "/week?from=homepage&utm_source=landing&utm_campaign=homepage",
    { waitUntil: "domcontentloaded" },
  );
  await expect(
    page.getByRole("dialog", { name: "Welcome to Compass Calendar" }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("region", { name: "Timed events grid" }),
  ).toBeVisible();
});

test("returning guests bypass first-visit practice from the homepage", async ({
  page,
}) => {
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
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  test("the mobile landing shows the pitch and email action without a tutorial", async ({
    page,
  }) => {
    await page.goto("/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Your calendar, without the clicking.",
    );
    await expect(page.getByText("Draft at 11:00 AM")).toHaveCount(0);
    await expect(page.getByRole("log")).toBeHidden();
    await expect(
      page.getByRole("list", { name: "Compass features" }),
    ).toContainText("Quiet by design: no AI, no clutter.");
    await expect(
      page.getByRole("link", { name: "Open calendar" }),
    ).toBeHidden();
    await expect(
      page.getByRole("textbox", { name: "Your email" }),
    ).not.toBeFocused();
    await expect(
      page.getByRole("button", { name: "Send me the desktop link" }),
    ).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("link", { name: "Log in" })).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Create an account" }),
    ).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Pricing" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Docs" })).toBeVisible();
    await expect(page.getByRole("link", { name: "src" })).toBeVisible();
  });

  test("a visitor can email themselves the link and reveal the Compass pirate", async ({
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
    const email = page.getByRole("textbox", { name: "Your email" });
    const pirate = page.getByRole("img", {
      name: "Pixel pirate cheering",
      includeHidden: true,
    });
    await expect(pirate).toBeHidden();
    await expect(email).toHaveAttribute("inputmode", "email");
    await expect(email).toHaveAttribute("enterkeyhint", "send");

    await email.fill("visitor@example.com");
    await email.press("Enter");

    await expect(page.getByRole("status")).toHaveText(
      "See ye on desktop. Check your inbox for the Compass link.",
    );
    await expect(pirate).toBeVisible();
    await expect(email).toBeEmpty();
    await expect(email).not.toBeFocused();
    await expect(page).toHaveURL("/");
  });

  test("validation and a retryable send failure are announced inline", async ({
    page,
  }) => {
    let releaseResponse!: () => void;
    const response = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    let requests = 0;
    await page.route("**/api/landing/desktop-reminder", async (route) => {
      requests += 1;
      if (requests === 1) {
        await response;
        await route.fulfill({ status: 502 });
      } else {
        await route.fulfill({ json: { ok: true } });
      }
    });
    await page.goto("/");
    const email = page.getByRole("textbox", { name: "Your email" });
    const send = page.getByRole("button", { name: "Send me the desktop link" });
    const status = page.getByRole("status");

    await email.fill("invalid");
    await send.tap();
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(status).toHaveText("Enter a valid email address.");
    expect(requests).toBe(0);

    await email.fill("visitor@example.com");
    await send.tap();
    try {
      await expect(status).toHaveText("Sending…");
      await expect(send).toBeDisabled();
    } finally {
      releaseResponse();
    }
    await expect(status).toHaveText(
      "Couldn’t send the link. Please try again.",
    );
    await expect(email).toHaveValue("visitor@example.com");
    await expect(send).toBeEnabled();
    expect(requests).toBe(1);

    await send.tap();
    await expect(status).toContainText("See ye on desktop.");
    expect(requests).toBe(2);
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
