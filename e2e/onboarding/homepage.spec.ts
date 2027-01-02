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

test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the terminal answers commands and opens apps", async ({ page }) => {
    await page.route("**/api/public/stats", (route) =>
      route.fulfill({ json: { signups: 1204, events: 98_765 } }),
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("COMPASS");
    const prompt = page.getByRole("textbox", { name: "Terminal command" });
    const output = page.getByRole("log", { name: "Terminal output" });

    await prompt.fill("help");
    await prompt.press("Enter");
    await expect(output).toContainText("Commands: about, pricing");
    await expect(output).toContainText("open meetings");

    await prompt.fill("about");
    await prompt.press("Enter");
    await expect(output).toContainText(
      "1,204 people have signed up for Compass",
    );
    await expect(output).toContainText("98,765 events processed by Compass");
    await output.getByRole("button", { name: /privacy/ }).click();
    await expect(
      output.getByRole("link", { name: "Read the full policy" }),
    ).toHaveAttribute("href", "https://www.compasscalendar.com/privacy");

    await prompt.fill("nope");
    await prompt.press("Enter");
    await expect(output).toContainText("command not found: nope. Try help.");

    await prompt.fill("open meet");
    await prompt.press("Enter");
    const meet = page.getByRole("region", { name: "Compass Meetings" });
    await expect(meet).toBeVisible();
    await expect(
      meet.getByRole("link", { name: /Learn about Compass Meetings/ }),
    ).toHaveAttribute("href", /\/meet\?from=homepage/);

    await page.keyboard.press("Escape");
    await expect(meet).toBeHidden();
    // The empty desktop shows a life view quote, a new one each time.
    const quote = page.locator("#empty");
    await expect(quote).toBeVisible();
    await expect(quote).toHaveText(/^“.+” \(.+\)$/);
    const first = await quote.textContent();
    await page.getByRole("button", { name: "Open Meetings" }).click();
    await page.keyboard.press("Escape");
    await expect(quote).toBeVisible();
    await expect(quote).not.toHaveText(first ?? "");
  });

  test("the renamed terminal app opens without changing the booking URL", async ({
    page,
  }) => {
    await page.goto("/");
    const prompt = page.getByRole("textbox", { name: "Terminal command" });
    const output = page.getByRole("log", { name: "Terminal output" });
    await prompt.fill("ls");
    await prompt.press("Enter");
    await expect(output).toContainText("Meetings.app");
    await prompt.fill("open meetings");
    await prompt.press("Enter");
    const meetings = page.getByRole("region", { name: "Compass Meetings" });
    await expect(meetings).toBeVisible();
    await expect(
      meetings.getByRole("link", { name: /Learn about Compass Meetings/ }),
    ).toHaveAttribute("href", /\/meet\?from=homepage/);
  });

  test("the prompt keeps the focus and the menubar menus work", async ({
    page,
  }) => {
    await page.goto("/");
    const prompt = page.getByRole("textbox", { name: "Terminal command" });
    await expect(prompt).toBeFocused();

    await page.getByRole("heading", { level: 1 }).click();
    await expect(prompt).toBeFocused();

    await page.getByText("View", { exact: true }).click();
    await page.getByRole("button", { name: "Pricing", exact: true }).click();
    await expect(page.getByRole("log")).toContainText("$7.99/mo");
    await expect(prompt).toBeFocused();

    await page.getByText("File", { exact: true }).click();
    await page
      .getByRole("button", { name: "Meetings.app", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Compass Meetings" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Meetings.app", exact: true }),
    ).toBeHidden();
  });

  test("menu keys run commands and desktop icons open windows", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Pricing" }).click();
    await expect(page.getByRole("log")).toContainText("$7.99/mo");

    await page.getByRole("button", { name: "Open Calendar" }).click();
    const calendar = page.getByRole("region", { name: "Compass Calendar" });
    await expect(calendar).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Open Calendar" }),
    ).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Open Trash" }).click();
    await page.getByRole("button", { name: "Empty Trash" }).click();
    await expect(page.getByText("Trash is empty.")).toBeVisible();

    await page.getByRole("button", { name: "Close Trash" }).click();
    await expect(page.getByRole("region", { name: "Trash" })).toBeHidden();
  });

  test("the holiday gift links to checkout with the code", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 20, 10));
    await page.goto("/");
    await page.getByRole("button", { name: "Open Gift" }).click();
    await expect(
      page.getByRole("link", { name: /Sign up with AHAB30/ }),
    ).toHaveAttribute("href", /\/week\?checkout=1&promo=AHAB30/);
  });

  test("the gift is gone after it expires", async ({ page }) => {
    // 11:59 PM MT on Jan 2, 2027, wherever the visitor is.
    await page.clock.setFixedTime(new Date("2027-01-03T06:59:00Z"));
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Open Terminal" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Open Gift" })).toHaveCount(
      0,
    );
  });

  test("the gift leaves a page left open when it expires", async ({ page }) => {
    await page.clock.install({ time: new Date("2027-01-03T06:58:00Z") });
    await page.goto("/");
    await page.getByRole("button", { name: "Open Gift" }).click();
    await expect(
      page.getByRole("region", { name: "Holiday deal" }),
    ).toBeVisible();
    await page.clock.runFor(61_000);
    await expect(page.getByRole("button", { name: "Open Gift" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("region", { name: "Holiday deal" }),
    ).toBeHidden();
  });

  test("Log in and Open calendar keep the visitor's campaign", async ({
    page,
  }) => {
    await page.goto("/?utm_source=newsletter");
    await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      /\/week\?auth=login/,
    );
    await expect(
      page.getByRole("link", { name: /Open calendar/ }),
    ).toHaveAttribute("href", /utm_source=newsletter/);
  });
});

test("new guests open the actual calendar from the homepage without welcome or practice", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Open calendar/i }).click();
  await expect(page).toHaveURL(/\/week\?from=homepage/);
  await expect(
    page.getByRole("dialog", { name: "Welcome to Compass Calendar" }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("region", { name: "Timed events grid" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Shortcut practice" }),
  ).toHaveCount(0);
});

test("the Calendar product page carries the fast-calendar pitch into guest entry", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page
      .getByRole("definition")
      .getByText("An elegant calendar", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open Calendar", exact: true })
    .click();
  await page
    .getByRole("link", { name: /Learn about Compass Calendar/ })
    .click();
  await expect(page).toHaveURL(/\/calendar\?from=homepage/);
  await expect(
    page.getByRole("heading", { name: "The fast calendar", level: 1 }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "Try Calendar as a guest" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/week\?from=calendar_product/);
  await expect(
    page.getByRole("region", { name: "Timed events grid" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Shortcut practice" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Getting started" }).click();
  const guide = page.getByRole("dialog", {
    name: "Welcome to Compass Calendar",
  });
  await expect(
    guide.getByText(/Guest events stay in this browser/),
  ).toBeVisible();
  await guide.getByRole("button", { name: "Create an account" }).click();
  await expect(guide).toBeHidden();
  await expect(page).toHaveURL(/auth=signup/);
  await expect(
    page.getByRole("dialog", { name: "Nice to meet you" }),
  ).toBeVisible();
});

test("a stale practice marker does not take over a homepage arrival", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
    localStorage.setItem(
      "compass.onboarding.shortcut-showcase-step",
      "in-progress",
    );
  });

  await page.goto("/");
  await page.keyboard.press("Alt+KeyO");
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

  test("the terminal becomes Notes, where a tap swaps the menu for a page", async ({
    page,
  }) => {
    await page.goto("/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await expect(
      page.getByRole("button", { name: "Open Notes" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "About Compass" }),
    ).toBeHidden();
    await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Terminal command" }),
    ).toBeHidden();
    await expect(
      page.getByRole("link", { name: /Open calendar/ }),
    ).toBeHidden();
    await expect(
      page
        .getByRole("region", { name: "Notes" })
        .getByRole("link", { name: /Learn about Compass Meetings/ }),
    ).toHaveAttribute("href", /\/meet\?from=homepage/);

    const menuItem = page.getByRole("button", { name: "What is this?" });
    await menuItem.tap();
    const output = page.getByRole("log");
    await expect(output).toContainText("Tap Setup meetings to see it.");
    await expect(output).not.toContainText("compass:~$");
    await expect(menuItem).toBeHidden();

    await page.getByRole("button", { name: "Back" }).tap();
    await expect(menuItem).toBeVisible();
    await page.getByRole("button", { name: "About" }).tap();
    await output.getByRole("button", { name: "Privacy", exact: true }).tap();
    await expect(output).toContainText("We do not sell your personal data.");
    await expect(output).not.toContainText("ABOUT COMPASS");

    await page.getByRole("button", { name: "Open Meetings" }).tap();
    await page
      .getByRole("region", { name: "Compass Meetings" })
      .getByRole("link", { name: /Learn about Compass Meetings/ })
      .tap();
    await expect(page).toHaveURL(/\/meet\?from=homepage/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "More client meetings. Fewer emails.",
      }),
    ).toBeVisible();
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
    await page.getByRole("button", { name: "Open Calendar" }).tap();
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
    await page.getByRole("button", { name: "Open Calendar" }).tap();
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

test("the pitch, login and guest entry work without page scripts", async ({
  page,
}) => {
  await page.route("**/start/desktop.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute(
    "href",
    /auth=login/,
  );
  await expect(
    page.getByRole("link", { name: /Open calendar/ }),
  ).toHaveAttribute("href", /\/week\?/);
});
