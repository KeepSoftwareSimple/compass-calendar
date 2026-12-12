import { expect, type Page, test } from "@playwright/test";
import {
  dispatchClick,
  GUEST_MEETING_SETUP_HOST_USER_ID,
  HOST_ACCOUNT_EMAIL,
  prepareGuestMeetingSetup,
  SETUP_WIZARD_FORWARD_BUTTON,
} from "../booking/booking-harness";
import { E2E_APP_CONFIG_VERSION } from "../utils/test-constants";

const REFLECTION_INVITE = "Weekly reflections";
const ESTABLISHED_SIGNED_UP_AT = new Date(
  Date.now() - 30 * 86_400_000,
).toISOString();
const RECENT_SIGNED_UP_AT = new Date().toISOString();

const jsonResponse = (body: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify(body),
});

const seedFinishedOnboarding = () => {
  localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
  localStorage.setItem("compass.onboarding.has-seen-shortcut-showcase", "true");
  localStorage.setItem(
    "compass.onboarding.shortcut-showcase-outcome",
    "completed",
  );
  localStorage.setItem("compass.onboarding.first-event-done", "completed");
};

const stubSignedInWeekRoutes = async (page: Page, signedUpAt: string) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/api/user/reflection-preferences")) {
      return route.fulfill(
        jsonResponse({ available: true, paused: false, preferences: null }),
      );
    }
    if (path.endsWith("/api/user/profile")) {
      return route.fulfill(
        jsonResponse({
          userId: GUEST_MEETING_SETUP_HOST_USER_ID,
          email: HOST_ACCOUNT_EMAIL,
          name: "Host User",
          firstName: "Host",
          lastName: "User",
          locale: "en-US",
          picture: "",
          signedUpAt,
        }),
      );
    }
    if (path.endsWith("/api/config")) {
      return route.fulfill(
        jsonResponse({
          version: E2E_APP_CONFIG_VERSION,
          providers: {
            google: { signIn: true, connect: true },
            microsoft: { signIn: false, connect: false },
            apple: { signIn: false, connect: false },
          },
          billing: {
            isConfigured: false,
            enforcement: true,
            trialLengthDays: 7,
          },
        }),
      );
    }
    if (path.endsWith("/api/user/metadata")) {
      return route.fulfill(
        jsonResponse({
          connections: [
            {
              id: "e2e-connection-1",
              provider: "google",
              state: "healthy",
              stateReason: null,
              lastSyncedAt: null,
              lastHealthyAt: null,
              accountEmail: HOST_ACCOUNT_EMAIL,
              connectionState: "HEALTHY",
              canSuggestContacts: false,
            },
          ],
        }),
      );
    }
    if (path.endsWith("/api/calendars")) {
      return route.fulfill(jsonResponse({ calendars: [] }));
    }
    if (path.endsWith("/api/event") && route.request().method() === "GET") {
      return route.fulfill(jsonResponse({ events: [] }));
    }
    return route.fulfill(jsonResponse({}));
  });
};

const signInOnWeekView = async (page: Page) => {
  await page.addInitScript(seedFinishedOnboarding);
  await page.addInitScript(() => {
    (
      window as Window & { __COMPASS_E2E_TEST__?: boolean }
    ).__COMPASS_E2E_TEST__ = true;
    localStorage.setItem(
      "compass.auth",
      JSON.stringify({
        hasAuthenticated: true,
        lastKnownEmail: "host@example.com",
      }),
    );
  });
  const profileLoaded = page.waitForResponse(
    (response) => response.url().includes("/api/user/profile") && response.ok(),
  );
  await page.goto("/week", { waitUntil: "domcontentloaded" });
  await profileLoaded;
  await expect(
    page.getByRole("heading", { level: 1 }).getByRole("button"),
  ).toBeVisible({ timeout: 15000 });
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
};

const advanceGuestMeetingSetupToGoLive = async (
  page: import("@playwright/test").Page,
) => {
  const settingsDialog = page.getByRole("dialog", { name: "Settings" });
  const continueButton = settingsDialog.getByRole("button", {
    name: SETUP_WIZARD_FORWARD_BUTTON,
  });

  await expect(settingsDialog.getByText(/^Step 1 of \d+$/)).toBeVisible({
    timeout: 15000,
  });
  for (let step = 0; step < 3; step += 1) {
    await dispatchClick(continueButton);
  }
  await expect(
    settingsDialog.getByRole("heading", { name: "Ready to go live" }),
  ).toBeVisible();
  return settingsDialog;
};

test("hides weekly reflections for an established host during guest meeting setup", async ({
  page,
}) => {
  const harness = await prepareGuestMeetingSetup(page, {
    signedUpAt: ESTABLISHED_SIGNED_UP_AT,
  });
  const settingsDialog = await advanceGuestMeetingSetupToGoLive(page);

  await dispatchClick(
    settingsDialog.getByRole("button", { name: /Publish your meeting page/ }),
  );
  await harness.completeSignUp();
  await expect(
    settingsDialog.getByRole("heading", { name: "Ready to go live" }),
  ).toBeVisible({ timeout: 15000 });
  await expect(
    page.getByRole("complementary", { name: REFLECTION_INVITE }),
  ).toHaveCount(0);
});

test("shows weekly reflections for an established host on the week view", async ({
  page,
}) => {
  await stubSignedInWeekRoutes(page, ESTABLISHED_SIGNED_UP_AT);
  await signInOnWeekView(page);

  await expect(
    page.getByRole("complementary", { name: REFLECTION_INVITE }),
  ).toBeVisible({ timeout: 15000 });
});

test("hides weekly reflections for a new host on the week view", async ({
  page,
}) => {
  await stubSignedInWeekRoutes(page, RECENT_SIGNED_UP_AT);
  await signInOnWeekView(page);

  await expect(
    page.getByRole("complementary", { name: REFLECTION_INVITE }),
  ).toHaveCount(0);
});
