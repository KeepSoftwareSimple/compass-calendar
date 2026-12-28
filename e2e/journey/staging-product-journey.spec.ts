import { expect, type Page, test } from "@playwright/test";
import { BookingAddressAvailabilityInputSchema } from "@core/types/booking.contracts";

test.use({
  storageState: { cookies: [], origins: [] },
  serviceWorkers: "block",
});

const PRODUCTION_HOSTS = ["compasscalendar.com", "www.compasscalendar.com"];

const MEET_FREE_SUMMARY_COPY =
  "Set up your link before signing up. No card or trial.";
/** Still served on production until the next production deploy. */
const MEET_FREE_SUMMARY_LEGACY_COPY = "Unlimited bookings. No card or trial.";

function targetsProductionVisitorJourney(baseURL: string | undefined): boolean {
  if (!baseURL) return false;
  return PRODUCTION_HOSTS.includes(new URL(baseURL).hostname);
}

async function expectMeetFreeSummaryVisible(
  page: Page,
  baseURL: string | undefined,
) {
  const currentCopy = page.getByText(MEET_FREE_SUMMARY_COPY);
  if (targetsProductionVisitorJourney(baseURL)) {
    await expect(
      currentCopy.or(page.getByText(MEET_FREE_SUMMARY_LEGACY_COPY)),
    ).toBeVisible();
    return;
  }
  await expect(currentCopy).toBeVisible();
}

function allowsProductionVisitorRequest(
  url: URL,
  method: string,
  pageOrigin: string,
  body?: unknown,
): boolean {
  if (
    url.protocol !== "https:" ||
    !PRODUCTION_HOSTS.includes(url.hostname) ||
    url.port ||
    url.username ||
    url.password
  ) {
    return false;
  }
  if (method === "GET" || method === "HEAD") return true;

  // This POST is a read-only lookup of whether an address is already taken.
  // A strict body, exact same-origin path and no query prevent other writes.
  return (
    method === "POST" &&
    url.origin === pageOrigin &&
    url.pathname === "/api/booking/address-availability" &&
    !url.search &&
    !url.hash &&
    BookingAddressAvailabilityInputSchema.safeParse(body).success
  );
}

// Production can reuse the same visitor checks without customer mutations or
// artificial analytics. Allow anonymous GET/HEAD and the one read-only address
// lookup POST. Block all other writes and third-party requests.
test.beforeEach(async ({ page, baseURL }) => {
  if (!baseURL) throw new Error("Visitor journey requires a deployment URL");
  const target = new URL(baseURL);
  if (target.hostname === "staging.compasscalendar.com") return;
  if (
    target.protocol !== "https:" ||
    !PRODUCTION_HOSTS.includes(target.hostname)
  ) {
    throw new Error("Visitor journey target is not a supported deployment");
  }
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    let body: unknown;
    if (
      request.method() === "POST" &&
      request.headers()["content-type"]?.split(";")[0]?.trim() ===
        "application/json"
    ) {
      try {
        body = request.postDataJSON();
      } catch {
        // Non-JSON bodies cannot pass the strict address schema.
      }
    }
    if (
      !allowsProductionVisitorRequest(
        url,
        request.method(),
        new URL(page.url()).origin,
        body,
      )
    ) {
      await route.abort();
      return;
    }
    await route.continue();
  });
});

test("visitor read-only network guard permits only address lookup POST", () => {
  const origin = "https://compasscalendar.com";
  const lookup = new URL("/api/booking/address-availability", origin);
  const body = { slug: "visitor-journey-qa-12345" };
  const allows = (url: URL, method: string, input?: unknown) =>
    allowsProductionVisitorRequest(url, method, origin, input);

  expect(allows(new URL("/meet", origin), "GET")).toBe(true);
  expect(allows(new URL("/meet", origin), "HEAD")).toBe(true);
  expect(allows(lookup, "POST", body)).toBe(true);
  expect(allows(lookup, "POST", { ...body, email: "not-allowed" })).toBe(false);
  expect(allows(lookup, "POST", { slug: "" })).toBe(false);
  expect(allows(lookup, "POST", null)).toBe(false);
  expect(allows(lookup, "PUT", body)).toBe(false);
  expect(allows(new URL("/api/booking/page", origin), "POST", body)).toBe(
    false,
  );
  expect(
    allows(
      new URL("/api/booking/pages/test/reservations", origin),
      "POST",
      body,
    ),
  ).toBe(false);
  expect(
    allows(
      new URL("/api/booking/address-availability?x=1", origin),
      "POST",
      body,
    ),
  ).toBe(false);
  expect(
    allows(
      new URL(lookup.pathname, "https://www.compasscalendar.com"),
      "POST",
      body,
    ),
  ).toBe(false);
  expect(
    allows(new URL(lookup.pathname, "https://example.invalid"), "POST", body),
  ).toBe(false);
  expect(allows(new URL("/api/signup", origin), "POST", body)).toBe(false);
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
  baseURL,
}) => {
  await page.goto("/meet");
  await expectMeetFreeSummaryVisible(page, baseURL);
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
    signup.getByText("Compass Calendar is free. No card or trial required."),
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
    setup.getByRole("heading", { name: "When can people meet with you?" }),
  ).toBeVisible();
  await setup.getByRole("button", { name: "Back" }).click();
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
  const meet = page
    .getByRole("link", {
      name: "Import my Calendly meetings",
      exact: true,
    })
    .first();
  await expect(meet).toHaveAttribute(
    "href",
    "/meetings?meetingSetup=1&from=calendly_switch",
  );

  await page.goto(`/for/calendly-users?${campaign}`);
  const meetHref =
    "/meetings?meetingSetup=1&from=calendly_switch&utm_source=external_qa&utm_campaign=guide_check&gclid=sample";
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
  const signups = page.getByRole("link", { name: "Sign up free", exact: true });
  await expect(signups).toHaveCount(2);
  const signupHref = `/?auth=signup&from=calendar_product&${tags}`;
  await expect(signups.first()).toHaveAttribute("href", signupHref);
  await expect(signups.last()).toHaveAttribute("href", signupHref);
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
    page.getByRole("link", { name: "Try paid bookings free", exact: true }),
  ).toHaveAttribute(
    "href",
    `/meetings?meetingSetup=1&from=homepage_paid_setup&${tags}`,
  );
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
