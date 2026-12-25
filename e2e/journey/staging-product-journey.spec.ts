import { expect, test } from "@playwright/test";

test.use({
  storageState: { cookies: [], origins: [] },
  serviceWorkers: "block",
});

// Production can reuse the same visitor checks without customer mutations or
// artificial analytics. Prevent network writes and third-party requests;
// only anonymous GET/HEAD and read-only public POST probes may leave Chromium.
const READ_ONLY_PUBLIC_POST_PATHS = ["/api/booking/address-availability"];

function visitorJourneyRequestAllowed(
  method: string,
  url: URL,
  allowedHosts: string[],
): boolean {
  if (url.protocol !== "https:" || !allowedHosts.includes(url.hostname)) {
    return false;
  }
  if (method === "GET" || method === "HEAD") return true;
  return (
    method === "POST" && READ_ONLY_PUBLIC_POST_PATHS.includes(url.pathname)
  );
}

test.beforeEach(async ({ page, baseURL }) => {
  if (!baseURL) throw new Error("Visitor journey requires a deployment URL");
  const target = new URL(baseURL);
  if (target.hostname === "staging.compasscalendar.com") return;
  const allowedHosts = ["compasscalendar.com", "www.compasscalendar.com"];
  if (target.protocol !== "https:" || !allowedHosts.includes(target.hostname)) {
    throw new Error("Visitor journey target is not a supported deployment");
  }
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!visitorJourneyRequestAllowed(request.method(), url, allowedHosts)) {
      await route.abort();
      return;
    }
    await route.continue();
  });
});

test("homepage → Calendar product → usable guest week", async ({ page }) => {
  // Keep the whole week visible so a Friday or Saturday save is in view.
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Open Calendar", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Learn about Compass Calendar" })
    .click();
  await expect(
    page.getByRole("heading", { name: "The fast calendar" }),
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
  await expect(
    page.getByRole("region", { name: "Shortcut practice" }),
  ).toHaveCount(0);

  // Guest mode writes only to this browser's isolated storage.
  await page.getByRole("button", { name: "Add event", exact: true }).click();
  const editor = page.getByRole("form");
  await expect(editor.getByRole("textbox", { name: "Title" })).toHaveValue("");
  const title = "Visitor journey first event";
  await editor.getByRole("textbox", { name: "Title" }).fill(title);
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  const savedEvent = page.getByRole("button", {
    name: /^Timed event: Visitor journey first event\s*,/,
  });
  await expect(savedEvent).toBeVisible();
  await page.reload();
  await expect(savedEvent).toBeVisible();

  // The mouse path must also persist edits and deletions in guest storage.
  await savedEvent.click();
  await expect(editor.getByRole("textbox", { name: "Title" })).toHaveValue(
    title,
  );
  await editor
    .getByRole("textbox", { name: "Title" })
    .fill("Visitor journey edited event");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  const editedEvent = page.getByRole("button", {
    name: /^Timed event: Visitor journey edited event\s*,/,
  });
  await expect(editedEvent).toBeVisible();
  await page.reload();
  await expect(editedEvent).toBeVisible();
  await expect(savedEvent).toHaveCount(0);
  await editedEvent.click();
  page.once("dialog", (dialog) => dialog.accept());
  await editor
    .getByRole("group", { name: "Event actions" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(editedEvent).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Timed events grid" }),
  ).toBeVisible();
  await expect(editedEvent).toHaveCount(0);

  await page
    .getByRole("button", { name: "Getting started", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Try a practice round" }),
  ).toBeVisible();
});

test("Meet bottom CTA reaches account signup without asking for a card", async ({
  page,
}) => {
  await page.goto("/meet");
  await expect(
    page.getByText("Unlimited bookings. No card or trial."),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Get a free booking link" })
    .last()
    .click();

  await expect(page).toHaveURL(/\/meetings\?meetingSetup=1$/);
  const setup = page.getByRole("main");
  await expect(
    setup.getByRole("heading", { name: "Pick your address" }),
  ).toBeVisible();
  await expect(setup.getByLabel("Page address")).toHaveValue(/^[a-z0-9-]+$/);

  await setup.getByRole("button", { name: "Use this address" }).click();
  await expect(
    setup.getByRole("heading", { name: "When can people meet with you?" }),
  ).toBeVisible();
  await setup.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    setup.getByRole("heading", { name: "How long is a meeting?" }),
  ).toBeVisible();
  await setup.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    setup.getByText("One free booking link. No card required."),
  ).toBeVisible();

  await setup
    .getByRole("button", { name: "Publish your meeting page" })
    .click();
  const signup = page.getByRole("dialog", { name: "Nice to meet you" });
  await expect(
    signup.getByText(
      "Sign up to publish your meeting page. Your settings are saved.",
    ),
  ).toBeVisible();
  await expect(
    signup.getByRole("button", { name: /Continue with Google/i }),
  ).toBeVisible();
  await expect(
    signup.getByRole("button", { name: /Continue with Microsoft/i }),
  ).toBeVisible();
  await expect(signup.getByRole("textbox", { name: "Email" })).toHaveCount(0);
  await expect(signup.getByLabel("Password", { exact: true })).toHaveCount(0);
  await expect(
    signup.getByText(/Your \d+-day free trial starts when you sign up/),
  ).toHaveCount(0);

  await signup
    .getByRole("button", { name: "Sign up with email instead" })
    .click();
  await expect(signup.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(signup.getByLabel("Password", { exact: true })).toBeVisible();
});

test("Meet mobile draft survives refresh and resume", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 851 });
  await page.goto("/meetings?meetingSetup=1");
  const setup = page.getByRole("main");
  const address = `visitor-journey-${Date.now()}`;
  await setup.getByLabel("Page address").fill(address);
  await setup.getByRole("button", { name: "Use this address" }).click();
  await expect(
    setup.getByRole("heading", { name: "When can people meet with you?" }),
  ).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Resume meeting setup" }).click();
  await expect(
    setup.getByRole("heading", { name: "Pick your address" }),
  ).toBeVisible();
  await expect(setup.getByLabel("Page address")).toHaveValue(address);
});

test("Meet pricing and bottom action fit a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/meet");
  await expect(page.getByRole("table")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Get a free booking link" }).last(),
  ).toHaveAttribute("href", "/meetings?meetingSetup=1");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("guide CTAs carry only incoming campaign tags through the handoff", async ({
  page,
}) => {
  const campaign =
    "utm_source=external_qa&utm_campaign=guide_check&gclid=sample&token=ignore";

  await page.goto("/for/calendly-users");
  const meet = page.getByRole("link", {
    name: "Get a free booking link",
    exact: true,
  });
  await expect(meet).toHaveAttribute("href", "/meetings?meetingSetup=1");

  await page.goto(`/for/calendly-users?${campaign}`);
  const meetHref =
    "/meetings?meetingSetup=1&utm_source=external_qa&utm_campaign=guide_check&gclid=sample";
  await expect(meet).toHaveAttribute("href", meetHref);
  await meet.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === meetHref);

  await page.goto(`/guides/work-and-personal-calendars?${campaign}`);
  await expect(
    page.getByRole("link", { name: "Try Calendar as a guest" }),
  ).toHaveAttribute(
    "href",
    "/week?from=calendar_product&utm_source=external_qa&utm_campaign=guide_check&gclid=sample",
  );
});

test("comparison links carry attribution into signed-out Meet setup", async ({
  page,
}) => {
  const tags = "utm_source=external_qa&utm_campaign=compare_check&gclid=sample";
  const incoming = `${tags}&token=ignore`;
  const setupHref = `/meetings?meetingSetup=1&${tags}`;
  const comparisonHref = `/calendly-alternative?${tags}`;
  const guideHref = `/for/calendly-users?${tags}`;

  await page.goto(`/for/calendly-users?${incoming}`);
  await page
    .getByRole("link", { name: "Compare Compass Meetings and Calendly" })
    .click();
  await expect(page).toHaveURL(
    (url) => url.pathname + url.search === comparisonHref,
  );
  await page
    .getByRole("link", { name: "Read the step-by-step switching guide" })
    .click();
  await expect(page).toHaveURL(
    (url) => url.pathname + url.search === guideHref,
  );

  for (const competitor of ["calendly", "savvycal", "tidycal"]) {
    await page.goto(`/${competitor}-alternative?${incoming}`);
    const actions = page.getByRole("link", {
      name: "Get a free booking link",
      exact: true,
    });
    await expect(actions.first()).toHaveAttribute("href", setupHref);
    await expect(actions.last()).toHaveAttribute("href", setupHref);
    // The app may consume setup and attribution parameters after startup.
    await Promise.all([
      page.waitForRequest((request) => {
        const url = new URL(request.url());
        return (
          request.isNavigationRequest() &&
          url.pathname + url.search === setupHref
        );
      }),
      actions.first().click(),
    ]);
    await expect(
      page.getByRole("heading", { name: "Pick your address" }),
    ).toBeVisible();
  }
});

test("Calendar product links preserve campaign tags and guest entry", async ({
  page,
}) => {
  const tags =
    "utm_source=external_qa&utm_campaign=calendar_check&gclid=sample";
  await page.goto(`/calendar?${tags}&token=ignore`);
  const guest = page.getByRole("link", { name: "Try Calendar as a guest" });
  const guestHref = `/week?from=calendar_product&${tags}`;
  await expect(guest.first()).toHaveAttribute("href", guestHref);
  await expect(guest.last()).toHaveAttribute("href", guestHref);
  const trials = page.getByRole("link", { name: /^Start (a )?7-day trial$/ });
  await expect(trials).toHaveCount(2);
  const trialHref = `/?auth=signup&from=calendar_product&${tags}`;
  await expect(trials.first()).toHaveAttribute("href", trialHref);
  await expect(trials.last()).toHaveAttribute("href", trialHref);
  await expect(
    page.getByRole("link", {
      name: /How to see work and personal calendars together/,
    }),
  ).toHaveAttribute("href", `/guides/work-and-personal-calendars?${tags}`);
  const meet = page.getByRole("link", { name: "Explore Compass Meetings" });
  await expect(meet).toHaveAttribute("href", `/meet?${tags}`);
  await meet.click();
  await expect(page).toHaveURL(
    (url) => url.pathname + url.search === `/meet?${tags}`,
  );
});

test("homepage plan links retain campaign tags", async ({ page }) => {
  const tags =
    "utm_source=external_qa&utm_campaign=homepage_check&gclid=sample";
  await page.goto(`/?${tags}&unused=ignore`);
  const setupHref = `/meetings?meetingSetup=1&from=homepage_plan&${tags}`;
  const setup = page.getByRole("link", {
    name: "Get started free",
    exact: true,
  });
  await expect(setup).toHaveAttribute("href", setupHref);
  await expect(
    page.getByRole("link", { name: "Start 7-day trial", exact: true }),
  ).toHaveAttribute("href", `/?auth=signup&from=homepage_plan&${tags}`);
  await expect(
    page.getByRole("link", { name: "See Compass Calendar" }),
  ).toHaveAttribute("href", `/calendar?from=homepage_plan&${tags}`);
  await expect(
    page.getByRole("link", { name: "See Compass Meetings" }),
  ).toHaveAttribute("href", `/meet?from=homepage_plan&${tags}`);
  await Promise.all([
    page.waitForRequest((request) => {
      const url = new URL(request.url());
      return (
        request.isNavigationRequest() && url.pathname + url.search === setupHref
      );
    }),
    setup.click(),
  ]);
  await expect(
    page.getByRole("heading", { name: "Pick your address" }),
  ).toBeVisible();
});
