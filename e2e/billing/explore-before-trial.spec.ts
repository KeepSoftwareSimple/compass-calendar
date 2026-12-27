import { expect, test } from "@playwright/test";
import {
  getViewSwitcherButton,
  openTimedEventFormWithKeyboard,
  waitForWritableCalendarsReady,
} from "../utils/event-test-utils";
import { E2E_APP_CONFIG_VERSION } from "../utils/test-constants";

test.use({ viewport: { width: 1280, height: 800 } });

// Shared dev server state is easier to reason about when these scenarios run
// in file order on one worker (CI already uses one worker globally).
test.describe.configure({ mode: "serial" });

const jsonResponse = (body: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify(body),
});

const awaitingCheckoutRoutes = async (
  page: import("@playwright/test").Page,
  options: {
    onEventPost?: () => void;
  } = {},
) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();

    if (path.endsWith("/api/config")) {
      return route.fulfill(
        jsonResponse({
          version: E2E_APP_CONFIG_VERSION,
          providers: {
            google: { signIn: false, connect: false },
            microsoft: { signIn: false, connect: false },
            apple: { signIn: false, connect: false },
          },
          billing: {
            isConfigured: true,
            enforcement: true,
            trialLengthDays: 7,
            publishableKey: "pk_test_e2e",
          },
        }),
      );
    }

    if (path.endsWith("/api/billing/status")) {
      return route.fulfill(
        jsonResponse({
          subscriptionStatus: "awaiting_checkout",
          trialEndsAt: null,
          isReadOnly: true,
        }),
      );
    }

    if (path.endsWith("/api/billing/subscription")) {
      return route.fulfill(
        jsonResponse({
          subscriptionStatus: "awaiting_checkout",
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          trialEndsAt: null,
          price: { amount: 799, currency: "usd", interval: "month" },
          paymentMethod: null,
          invoices: [],
        }),
      );
    }

    if (path.endsWith("/api/billing/checkout/session")) {
      return route.fulfill(
        jsonResponse({ clientSecret: "cs_test_e2e_explore_trial" }),
      );
    }

    if (path.endsWith("/api/calendars")) {
      return route.fulfill(
        jsonResponse({
          calendars: [
            {
              id: "cccccccccccccccccccccccc",
              name: "Personal",
              description: "",
              timeZone: null,
              foregroundColor: "#ffffff",
              backgroundColor: "#5484ed",
              provider: "local",
              access: "owner",
              isPrimary: true,
              isVisible: true,
              isActive: true,
              capabilities: {
                canReadAvailability: true,
                canReadDetails: true,
                canWrite: true,
                canManage: true,
                canWatchEvents: true,
                canInviteAttendees: false,
                conferenceKinds: [],
              },
            },
          ],
        }),
      );
    }

    if (path.endsWith("/api/event") && method === "GET") {
      return route.fulfill(jsonResponse({ events: [] }));
    }

    if (path.endsWith("/api/event") && method === "POST") {
      options.onEventPost?.();
    }

    if (path.endsWith("/api/user/metadata")) {
      return route.fulfill(jsonResponse({ connections: [] }));
    }

    return route.fulfill(jsonResponse({}));
  });

  await page.route("https://js.stripe.com/**", (route) => route.abort());
  await page.route("https://*.stripe.com/**", (route) => route.abort());
};

const signInAwaitingCheckout = async (
  page: import("@playwright/test").Page,
) => {
  const calendarsLoaded = page.waitForResponse(
    (response) => response.url().includes("/api/calendars") && response.ok(),
  );
  await page.addInitScript(() => {
    (
      window as Window & { __COMPASS_E2E_TEST__?: boolean }
    ).__COMPASS_E2E_TEST__ = true;
    localStorage.setItem(
      "compass.auth",
      JSON.stringify({
        hasAuthenticated: true,
        lastKnownEmail: "new@example.com",
      }),
    );
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
    localStorage.setItem(
      "compass.onboarding.has-seen-shortcut-showcase",
      "true",
    );
    localStorage.setItem("compass.onboarding.first-event-done", "dismissed");
  });

  await page.goto("/week", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () =>
      (
        window as Window & {
          __COMPASS_E2E_HOOKS__?: { setAuthenticated: (v: boolean) => void };
        }
      ).__COMPASS_E2E_HOOKS__ !== undefined,
  );
  await page.evaluate(() => {
    (
      window as Window & {
        __COMPASS_E2E_HOOKS__?: { setAuthenticated: (v: boolean) => void };
      }
    ).__COMPASS_E2E_HOOKS__?.setAuthenticated(true);
  });
  await calendarsLoaded;
  await waitForWritableCalendarsReady(page);
};

test("opening settings does not open the trial step", async ({ page }) => {
  await awaitingCheckoutRoutes(page);
  await signInAwaitingCheckout(page);

  await page.getByRole("button", { name: "Open settings" }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible({
    timeout: 10000,
  });
  await expect(
    page.getByRole("dialog", { name: "Start your 7-day trial" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
});

test("event create opens the draft without the trial step", async ({
  page,
}) => {
  await awaitingCheckoutRoutes(page);
  await signInAwaitingCheckout(page);

  await openTimedEventFormWithKeyboard(page);
  const titleInput = page.getByRole("form").getByPlaceholder("Title");
  await expect(
    page.getByRole("dialog", { name: "Start your 7-day trial" }),
  ).toHaveCount(0);
  expect(page.url()).not.toContain("auth=trial");

  await page.screenshot({
    path: test.info().outputPath("explore-draft-open-before-save.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(titleInput).toHaveCount(0);
});

test("save creates the event without the trial step, since Compass Calendar is free", async ({
  page,
}) => {
  let eventPosts = 0;
  await awaitingCheckoutRoutes(page, {
    onEventPost: () => {
      eventPosts += 1;
    },
  });
  await signInAwaitingCheckout(page);

  await openTimedEventFormWithKeyboard(page);
  const titleInput = page.getByRole("form").getByPlaceholder("Title");
  await titleInput.fill("Free calendar save");
  const saveButton = page.getByRole("form").getByRole("button", {
    name: "Save",
  });
  await saveButton.evaluate((el) => {
    (el as HTMLElement).click();
  });

  await expect.poll(() => eventPosts, { timeout: 15000 }).toBe(1);
  await expect(
    page.getByRole("dialog", { name: "Start your 7-day trial" }),
  ).toHaveCount(0);
  expect(page.url()).not.toContain("auth=trial");
});

test("switching views does not open the trial step", async ({ page }) => {
  await awaitingCheckoutRoutes(page);
  await signInAwaitingCheckout(page);

  await getViewSwitcherButton(page).waitFor({ state: "visible" });
  await page.locator("#mainGrid").focus();
  await page.keyboard.press("d");
  await page.waitForURL((url) => url.pathname.startsWith("/day"), {
    timeout: 10000,
  });

  await expect(
    page.getByRole("dialog", { name: "Start your 7-day trial" }),
  ).toHaveCount(0);
  expect(page.url()).not.toContain("auth=trial");
});
