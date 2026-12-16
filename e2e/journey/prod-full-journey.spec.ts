import { expect, test } from "@playwright/test";
import { COMPASS_SYNTHETIC_ACCOUNT_HEADER } from "@core/analytics/synthetic-account.util";
import {
  createEventTitle,
  dismissBringYourEventsPromptIfOpen,
  expectTimedEventVisible,
  fillTitleAndSaveEventForm,
  openTimedEventFormWithKeyboard,
  waitForWritableCalendarsReady,
} from "../utils/event-test-utils";
import {
  cleanupProdJourneyAccount,
  isJourneyEnabled,
  journeyCredentials,
  journeyProvider,
  logInJourneyAccount,
  logOutOfJourneyAccount,
  openJourneyTrialStep,
  registerJourneyAccountForCleanup,
  seedJourneyOnboarding,
  signUpJourneyAccount,
  uniqueJourneyEmail,
  waitForJourneySignUpComplete,
} from "./journey-leg.util";

const provider = journeyProvider("PROD");

const prodJourneyCleanupTarget = {
  email: "",
  password: "",
  pending: false,
};

test.use({ storageState: { cookies: [], origins: [] } });
test.use({ viewport: { width: 1280, height: 800 } });
test.use({
  extraHTTPHeaders: {
    [COMPASS_SYNTHETIC_ACCOUNT_HEADER]: "true",
  },
});

test.afterEach(async ({ page }, testInfo) => {
  if (!prodJourneyCleanupTarget.pending) return;
  const { email, password } = prodJourneyCleanupTarget;
  prodJourneyCleanupTarget.pending = false;
  testInfo.setTimeout(180_000);
  await cleanupProdJourneyAccount(page, {
    email,
    password,
    scope: "PROD",
  });
});

test(`prod full journey (${provider || "unset"})`, async ({ page }) => {
  test.skip(
    !isJourneyEnabled("PROD"),
    "Set PROD_JOURNEY_ENABLED=1 to run against production",
  );

  const { accountEmail, password } = journeyCredentials("PROD");

  await seedJourneyOnboarding(page, { snoozeConnectPrompt: true });

  const uniqueEmail = uniqueJourneyEmail(accountEmail);

  const checkoutRequests: string[] = [];
  await page.route("**/api/billing/checkout/session", async (route) => {
    checkoutRequests.push(route.request().method());
    await route.abort();
  });

  await signUpJourneyAccount(page, {
    name: "Prod Journey",
    email: uniqueEmail,
    password,
  });
  await waitForJourneySignUpComplete(page);
  prodJourneyCleanupTarget.email = uniqueEmail;
  prodJourneyCleanupTarget.password = password;
  prodJourneyCleanupTarget.pending = true;
  await registerJourneyAccountForCleanup("PROD", {
    email: uniqueEmail,
    password,
  });

  const trialDialog = await openJourneyTrialStep(page);
  const trialStarted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/billing/trial/start" &&
      response.request().method() === "POST",
    { timeout: 120_000 },
  );
  await trialDialog.getByRole("button", { name: "Start free trial" }).click();
  const response = await trialStarted;
  expect(response.ok()).toBe(true);
  const billing = await response.json();
  expect(billing).toMatchObject({
    subscriptionStatus: "trialing",
    isReadOnly: false,
    isCardlessTrial: true,
  });
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const trialDurationMs = Date.parse(billing.trialEndsAt) - Date.now();
  expect(Math.abs(trialDurationMs - sevenDaysMs)).toBeLessThan(2 * 60 * 1000);
  await expect(trialDialog).toBeHidden({ timeout: 30_000 });
  expect(checkoutRequests).toEqual([]);

  await waitForWritableCalendarsReady(page);
  await dismissBringYourEventsPromptIfOpen(page);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  const createdTitle = createEventTitle("Prod journey create");
  await openTimedEventFormWithKeyboard(page);
  await fillTitleAndSaveEventForm(page, createdTitle);
  await expectTimedEventVisible(page, createdTitle);

  const editedTitle = createEventTitle("Prod journey edit");
  await page.getByRole("button", { name: createdTitle }).last().click();
  await fillTitleAndSaveEventForm(page, editedTitle);
  await expectTimedEventVisible(page, editedTitle);

  await logOutOfJourneyAccount(page);
  // Wait for the logout to finish before navigating; a goto mid-logout can
  // abort it and leave the session alive, so the login form never renders.
  await expect(page.getByText(/logged out/i)).toBeVisible({ timeout: 30_000 });

  await logInJourneyAccount(page, { email: uniqueEmail, password });
  await page
    .locator("#mainGrid")
    .waitFor({ state: "visible", timeout: 60_000 });
  await expectTimedEventVisible(page, editedTitle, 60_000);
  const status = await page.evaluate(async () => {
    const response = await fetch("/api/billing/status", {
      credentials: "include",
    });
    if (!response.ok)
      throw new Error("Billing status not available after login");
    return response.json();
  });
  expect(status).toMatchObject({
    subscriptionStatus: "trialing",
    trialEndsAt: billing.trialEndsAt,
    isReadOnly: false,
  });
  expect(checkoutRequests).toEqual([]);
});
