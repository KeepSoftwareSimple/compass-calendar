import { expect, type Page, test } from "@playwright/test";
import { E2E_APP_CONFIG_VERSION } from "../utils/test-constants";

// Password-reset emails open /day?auth=reset&token=…. A visitor with stale
// Compass cookies still triggers 401s from account-scoped APIs; session expiry
// handling must not replace that link with ?auth=login.

test.use({
  storageState: { cookies: [], origins: [] },
  viewport: { width: 1280, height: 800 },
});

const jsonResponse = (status: number, body: unknown) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

function expiredFrontToken(): string {
  const payload = {
    uid: "stale-reset-user",
    ate: Date.now() - 60 * 60 * 1000,
    up: { sub: "stale-reset-user", exp: 1 },
  };
  return Buffer.from(JSON.stringify(payload)).toString("base64");
}

async function prepareStaleSessionForReset(page: Page) {
  await page.context().addCookies([
    {
      name: "sFrontToken",
      value: expiredFrontToken(),
      domain: "localhost",
      path: "/",
    },
  ]);

  await page.addInitScript(() => {
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
    localStorage.setItem("compass.onboarding.first-event-done", "dismissed");
    localStorage.setItem(
      "compass.auth",
      JSON.stringify({
        hasAuthenticated: true,
        lastKnownEmail: "returning@example.com",
      }),
    );
  });

  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path.endsWith("/api/config")) {
      return route.fulfill(
        jsonResponse(200, {
          version: E2E_APP_CONFIG_VERSION,
          providers: {
            google: { signIn: true, connect: true },
            microsoft: { signIn: false, connect: false },
            apple: { signIn: false, connect: false },
          },
          billing: { isConfigured: false },
        }),
      );
    }

    if (path.endsWith("/api/session/refresh")) {
      return route.fulfill(jsonResponse(401, { message: "unauthorised" }));
    }

    return route.fulfill(jsonResponse(401, { message: "unauthorised" }));
  });
}

test.describe("password reset deep link with stale session cookies", () => {
  test("shows the set-new-password form from /day and /week links", async ({
    page,
  }) => {
    await prepareStaleSessionForReset(page);
    const token = "e2e-reset-token";

    await page.goto(`/day?auth=reset&token=${token}`, {
      waitUntil: "domcontentloaded",
    });

    await expect(page).toHaveURL(
      new RegExp(`/day/\\d{4}-\\d{2}-\\d{2}\\?auth=reset&token=${token}`),
    );
    await expect(
      page.getByRole("heading", { name: /set new password/i }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page).not.toHaveURL(/auth=login/);

    await page.goto(`/week?auth=reset&token=${token}`, {
      waitUntil: "domcontentloaded",
    });

    await expect(page).toHaveURL(
      new RegExp(`/week\\?auth=reset&token=${token}`),
    );
    await expect(
      page.getByRole("heading", { name: /set new password/i }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page).not.toHaveURL(/auth=login/);
  });

  test("does not restore the reset link after the modal is dismissed", async ({
    page,
  }) => {
    await prepareStaleSessionForReset(page);
    const token = "probe-token";

    await page.goto(`/day?auth=reset&token=${token}`, {
      waitUntil: "domcontentloaded",
    });

    await expect(
      page.getByRole("heading", { name: /set new password/i }),
    ).toBeVisible({ timeout: 15_000 });

    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(new RegExp(`auth=reset.*${token}`), {
      timeout: 15_000,
    });
    await expect(
      page.getByRole("heading", { name: /set new password/i }),
    ).toHaveCount(0);

    const loginHeading = page.getByRole("heading", {
      name: /hey, welcome back/i,
    });
    // Login often follows reset dismiss on stale cookies, but 401 timing varies.
    await loginHeading
      .waitFor({ state: "visible", timeout: 5_000 })
      .catch(() => undefined);

    await page
      .getByRole("button", { name: /previous day/i })
      .click({ force: true });

    await expect(page).not.toHaveURL(new RegExp(`auth=reset.*${token}`));
    await page.waitForTimeout(1_500);
    await expect(page).not.toHaveURL(new RegExp(`auth=reset.*${token}`));
  });
});
