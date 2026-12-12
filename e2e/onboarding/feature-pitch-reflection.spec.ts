import { expect, test } from "@playwright/test";
import {
  dispatchClick,
  prepareGuestMeetingSetup,
  SETUP_WIZARD_FORWARD_BUTTON,
} from "../booking/booking-harness";
import { E2E_APP_CONFIG_VERSION } from "../utils/test-constants";

const jsonResponse = (body: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify(body),
});

const REFLECTION_INVITE = "Weekly reflections";

test("guest meeting setup does not show the weekly reflections pitch", async ({
  page,
}) => {
  await page.route("**/api/user/reflection-preferences", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        available: true,
        paused: false,
        preferences: null,
      }),
    });
  });

  const harness = await prepareGuestMeetingSetup(page);

  const settingsDialog = page.getByRole("dialog", { name: "Settings" });
  const continueButton = settingsDialog.getByRole("button", {
    name: SETUP_WIZARD_FORWARD_BUTTON,
  });

  await expect(settingsDialog.getByText(/^Step 1 of \d+$/)).toBeVisible({
    timeout: 15000,
  });
  await dispatchClick(continueButton);
  await dispatchClick(continueButton);
  await dispatchClick(continueButton);

  await expect(
    settingsDialog.getByRole("heading", { name: "Ready to go live" }),
  ).toBeVisible();

  await expect(
    page.getByRole("complementary", { name: REFLECTION_INVITE }),
  ).toHaveCount(0);
  await page.screenshot({
    path: "/opt/cursor/artifacts/after-guest-meet-setup-no-reflection-pitch.png",
    fullPage: true,
  });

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

test("an established signed-in user can see the weekly reflections pitch", async ({
  page,
}) => {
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
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
    localStorage.setItem(
      "compass.onboarding.has-seen-shortcut-showcase",
      "true",
    );
    localStorage.setItem(
      "compass.onboarding.shortcut-showcase-outcome",
      "finished",
    );
    localStorage.setItem("compass.onboarding.first-event-done", "completed");
    localStorage.setItem(
      "compass.shortcuts.personalization",
      JSON.stringify({
        version: 2,
        actions: {
          "calendar.week_nav": { invocations: 3, recentImpressions: 0 },
        },
        shortcuts: {},
      }),
    );
  });

  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/api/user/reflection-preferences")) {
      return route.fulfill(
        jsonResponse({
          available: true,
          paused: false,
          preferences: null,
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
            isConfigured: true,
            enforcement: true,
            trialLengthDays: 7,
          },
        }),
      );
    }
    if (path.endsWith("/api/billing/status")) {
      return route.fulfill(
        jsonResponse({
          subscriptionStatus: "trialing",
          trialEndsAt: new Date(Date.now() - 1 * 86_400_000).toISOString(),
          isReadOnly: false,
        }),
      );
    }
    if (path.endsWith("/api/user/profile")) {
      return route.fulfill(
        jsonResponse({
          userId: "e2e-user",
          email: "host@example.com",
          name: "Host User",
          firstName: "Host",
          lastName: "User",
          locale: "en-US",
          picture: "",
        }),
      );
    }
    if (path.endsWith("/api/user/metadata")) {
      return route.fulfill(
        jsonResponse({
          connections: [
            {
              id: "e2e-connection",
              provider: "google",
              state: "healthy",
              stateReason: null,
              lastSyncedAt: null,
              lastHealthyAt: null,
              accountEmail: "host@example.com",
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

  await page.goto("/week", { waitUntil: "domcontentloaded" });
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

  await expect(
    page.getByRole("complementary", { name: REFLECTION_INVITE }),
  ).toBeVisible({ timeout: 15000 });
  await page.screenshot({
    path: "/opt/cursor/artifacts/established-user-reflection-pitch.png",
    fullPage: true,
  });
});
