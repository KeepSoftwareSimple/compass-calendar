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

test("the desktop heading and tagline stay above the terminal in the same column", async ({
  page,
}) => {
  await page.goto("/");
  const heading = page.getByRole("heading", {
    level: 1,
    name: "COMPASS CALENDAR",
  });
  const tagline = page.getByText(
    "A keyboard calendar that makes scheduling almost fun.",
    { exact: true },
  );
  const terminal = page.getByRole("region", {
    name: "Interactive terminal demo",
  });

  for (const size of [
    { width: 2047, height: 1327 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(size);
    const [title, description, panel] = await Promise.all([
      heading.boundingBox(),
      tagline.boundingBox(),
      terminal.boundingBox(),
    ]);
    if (!title || !description || !panel) {
      throw new Error(
        "The desktop heading, tagline, and terminal must be visible",
      );
    }
    expect(title.x).toBeCloseTo(panel.x, 0);
    expect(description.x).toBeCloseTo(panel.x, 0);
    expect(title.y + title.height).toBeLessThan(description.y);
    expect(description.y + description.height).toBeLessThan(panel.y);
  }
});

test("Tab completes and cycles examples without running or trapping focus", async ({
  page,
}) => {
  await page.goto("/");
  const prompt = page.getByRole("textbox", { name: "Terminal command" });
  const output = page.getByRole("log", { name: "Terminal output" });
  const preview = page.locator("#command-preview");

  await expect(prompt).toBeFocused();
  await expect(preview).toHaveText("demo");
  await expect(prompt).toHaveAccessibleDescription(
    /^Type a number or try demo\. Tab completes or cycles\./,
  );
  await expect(prompt).toHaveValue("");
  await page.keyboard.press("Enter");
  await expect(output).toHaveText("compass:~$");
  await expect(page.getByText("0/3 complete")).toBeHidden();

  for (const command of ["demo", "about", "pricing"]) {
    await page.keyboard.press("Tab");
    await expect(prompt).toBeFocused();
    await expect(prompt).toHaveValue(command);
    await expect(output).toHaveText("compass:~$");
  }
  await page.keyboard.press("Tab");
  // Safari can skip links by default; don't override native focus order.
  await expect(prompt).not.toBeFocused();
  await prompt.focus();
  await expect(prompt).toBeFocused();

  await prompt.fill("ab");
  await page.keyboard.press("Tab");
  await expect(prompt).toHaveValue("about");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await expect(prompt).not.toBeFocused();
  await prompt.focus();
  await page.keyboard.press("Enter");
  await expect(output).toContainText("compass - a keyboard calendar");

  await prompt.fill("not-a-command");
  await page.keyboard.press("Tab");
  await expect(prompt).not.toBeFocused();
  await prompt.focus();
  await expect(prompt).toHaveValue("not-a-command");
  await page.keyboard.press("Shift+Tab");
  // Chromium can put scrollable terminal output in the tab order.
  await expect(prompt).not.toBeFocused();
});

test("the terminal retries initial focus without taking it from a visitor", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (options) {
      if (this.id === "command") {
        HTMLElement.prototype.focus = original;
        return;
      }
      original.call(this, options);
    };
  });
  await page.goto("/");
  const prompt = page.getByRole("textbox", { name: "Terminal command" });
  await expect(prompt).toBeFocused();

  const login = page.getByRole("link", { name: "Log in" });
  await login.focus();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(login).toBeFocused();
});

test.describe("animated command preview", () => {
  test.use({ reducedMotion: "no-preference" });

  test("previews real commands and never types into the field", async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto("/");
    const input = page.getByRole("textbox", { name: "Terminal command" });
    const preview = page.locator("#command-preview");
    const output = page.getByRole("log", { name: "Terminal output" });
    await expect(input).toBeFocused();
    await page.clock.runFor(350);
    await expect(preview).toHaveText("demo");
    await page.clock.runFor(850);
    await expect(preview).toHaveText(/^a(?:b(?:o(?:u(?:t)?)?)?)?$/);
    await expect(input).toHaveValue("");
    await expect(output).toBeEmpty();

    await page.keyboard.press("Tab");
    await expect(input).toHaveValue("about");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("pr");
    await page.clock.runFor(4000);
    await expect(preview).toBeEmpty();
    await expect(input).toHaveValue("pr");
    await page.keyboard.press("Tab");
    await expect(input).toHaveValue("pricing");
    await expect(output).toBeEmpty();
  });
});

test("the terminal accepts real input, recalls history, and opens shortcut practice for a new guest", async ({
  page,
}) => {
  await page.goto("/start?utm_campaign=launch-test");
  await expect(page).toHaveURL(/\/\?utm_campaign=launch-test$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "COMPASS CALENDAR",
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
  await expect(page.getByRole("list", { name: "Thursday agenda" })).toHaveCount(
    0,
  );
  await expect(page.locator("#week-draft")).toBeHidden();
  await expect(page.getByRole("link", { name: "Open calendar" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send me the desktop link" }),
  ).toBeHidden();

  await expect(prompt).toBeFocused();
  const masthead = page.getByRole("banner");
  await expect(masthead).toContainText(/\bCOMPASS\b/, { useInnerText: true });
  await expect(
    masthead.getByText("LANDING PAGE", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Privacy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Terms" })).toBeVisible();
  const terminal = page.getByRole("main");
  const menu = page.getByRole("list", { name: "Choose your adventure" });
  await expect(menu).toBeVisible();
  await expect(page.getByText("0/3 complete")).toBeHidden();

  await prompt.fill("1");
  await prompt.press("Enter");
  await expect(output).toContainText("compass - a keyboard calendar");
  await expect(output).toContainText("Microsoft Calendar");
  await page.getByRole("button", { name: "Pricing" }).click();
  await expect(output).toContainText("$7.99/mo");
  const pricingLink = output.getByRole("link", {
    name: "compasscalendar.com/pricing",
  });
  await expect(pricingLink).toHaveAttribute("href", "/pricing");
  await expect(pricingLink).toHaveAttribute("target", "_blank");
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

  await prompt.fill("2");
  await prompt.press("Enter");
  await expect(menu).toBeHidden();
  await expect(page.getByText("0/3 complete")).toBeVisible();
  await expect(page.getByRole("button", { name: "Run 11a" })).toBeVisible();
  await expect(prompt).toHaveAccessibleDescription(
    /^Type 11a, then press Enter\./,
  );
  await expect(page.locator(".block-cursor")).toBeVisible();
  await prompt.blur();
  await page.locator("#demo-count").click();
  await expect(prompt).toBeFocused();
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
  await page.keyboard.type("11a");
  await prompt.press("Enter");
  await expect(output).toContainText("compass:~$ 11a");
  await expect(output).toContainText("Draft placed at 11:00 AM.");
  await expect(
    page.getByRole("list", { name: "Demo steps" }).getByRole("listitem"),
  ).toHaveText(["✓ Draft", "2 Nudge", "3 Move"]);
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
  await expect(output).toContainText("Thu 11:15 AM.");
  await expect(page.getByText("Get it to noon. 3 more nudges.")).toBeVisible();
  const draftHint = page.locator("#draft-hint");
  await expect(draftHint).toContainText("Shift");
  await expect(draftHint).toContainText("↓");
  await expect(prompt).toHaveAccessibleDescription(/Shift/);
  await expect(prompt).toHaveAccessibleDescription(/↓/);
  await prompt.fill("hlep");
  await prompt.press("Enter");
  await expect(output).toContainText(
    "compass: hlep: command not found. Did you mean help?",
  );
  const after = await slot.boundingBox();
  expect(after?.y).toBeGreaterThan(before!.y);
  await prompt.fill("noon");
  await prompt.press("Enter");
  await expect(output).toContainText(
    "To nudge the draft, hold Shift and press ↓ (or click Later).",
  );
  await prompt.press("Shift+ArrowDown");
  await prompt.press("Shift+ArrowDown");
  await expect(page.getByText("Get it to noon. 1 more nudge.")).toBeVisible();
  await prompt.press("Shift+ArrowDown");
  await expect(output).toContainText("Pushed back to noon.");
  await expect(page.getByText("2/3 complete")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Move draft 15 minutes later" }),
  ).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Move draft to the next day" }),
  ).toBeVisible();
  await expect(draftHint).toContainText("Shift");
  await expect(draftHint).toContainText("→");
  await prompt.fill("fri");
  await prompt.press("Enter");
  await expect(output).toContainText(
    "To move the draft, hold Shift and press → (or click Next day).",
  );
  await prompt.press("Shift+ArrowRight");
  await expect(output).toContainText("Scheduled for Fri. Fun!");
  expect((await slot.boundingBox())?.x).toBeGreaterThan(before!.x);
  await expect(page.getByText("3/3 complete")).toBeVisible();
  await expect(page.getByText("Demo complete.", { exact: true })).toBeVisible();
  await expect(page.getByText(/nothing was saved|not saved/i)).toHaveCount(0);
  await expect(page.locator("#week-success-column")).toBeVisible();
  await expect(page.locator("#week-success-mark")).toBeVisible();
  await expect(page.getByRole("button", { name: "Replay" })).toBeVisible();
  const video = page.getByTitle("Compass Calendar demo video");
  await expect(video).toBeVisible();
  await expect(video).toHaveAttribute(
    "src",
    /youtube-nocookie\.com\/embed\/o0zWOazrpHw/,
  );
  await expect(page.getByRole("button", { name: "Discard draft" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "Replay" })).toHaveAttribute(
    "aria-keyshortcuts",
    "Alt+R",
  );
  await prompt.press("Alt+r");
  await expect(page.getByText("0/3 complete")).toBeVisible();
  await expect(page.locator("#week-success-column")).toBeHidden();
  await expect(video).toBeHidden();
  await page.getByRole("button", { name: "Run 11a" }).click();
  await expect(page.getByText("1/3 complete")).toBeVisible();
  await expect(output).not.toContainText("Fun!");

  await prompt.press("ArrowUp");
  await expect(prompt).toHaveValue("11a");
  await prompt.press("ArrowDown");
  await expect(prompt).toHaveValue("");
  await prompt.fill("clear");
  await prompt.press("Enter");
  await expect(output).toBeEmpty();
  await expect(page.locator("#week-draft")).toBeHidden();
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
  await expect(output).not.toContainText(
    "stats        Compass by the numbers (",
  );
  await expect(output).toContainText("open Compass Calendar");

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
  // Covers existing guests whose welcome was dismissed before this handoff
  // was added, even if they have not played shortcut practice.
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

  test("the mobile landing shows the pitch and email action without a tutorial", async ({
    page,
  }) => {
    await page.goto("/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Your calendar. At the speed of thought.",
    );
    await expect(page.getByText("Draft at 11:00 AM")).toBeVisible();
    await expect(page.getByRole("log")).toBeHidden();
    await expect(page.getByText("Morning standup")).toBeHidden();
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
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "Give your mouse a vacation.",
      "Simple.",
      "Bonus: You can cancel Calendly now.",
    ]);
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
