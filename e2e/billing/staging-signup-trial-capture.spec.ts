import { expect, test } from "@playwright/test";

const verifiedStorageState = process.env.STAGING_VERIFIED_TRIAL_STORAGE_STATE;

test.use({ viewport: { width: 1280, height: 800 } });

test("a verified staging fixture starts a trial without Stripe checkout", async ({
  browser,
}) => {
  test.skip(
    process.env.STAGING_SIGNUP_TRIAL_CAPTURE !== "1" || !verifiedStorageState,
    "Set STAGING_SIGNUP_TRIAL_CAPTURE=1 and supply a verified, unused staging fixture through STAGING_VERIFIED_TRIAL_STORAGE_STATE",
  );
  const baseUrl =
    process.env.STAGING_BASE_URL ?? "https://staging.compasscalendar.com";
  if (new URL(baseUrl).hostname !== "staging.compasscalendar.com") {
    throw new Error("This fixture check may only run against staging.");
  }
  const context = await browser.newContext({
    storageState: verifiedStorageState,
  });
  try {
    const page = await context.newPage();
    let checkoutCalls = 0;
    await page.route("**/api/billing/checkout/session", async (route) => {
      checkoutCalls += 1;
      await route.abort();
    });
    await page.goto(new URL("/week?auth=trial", baseUrl).href);
    const dialog = page.getByRole("dialog", {
      name: "Start your 7-day free trial",
    });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByText(/No card required/)).toBeVisible();

    const started = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/billing/trial/start" &&
        response.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Start free trial" }).click();
    const response = await started;
    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({
      subscriptionStatus: "trialing",
      isReadOnly: false,
      isCardlessTrial: true,
    });
    await expect(dialog).toBeHidden();
    expect(checkoutCalls).toBe(0);
  } finally {
    await context.close();
  }
});
