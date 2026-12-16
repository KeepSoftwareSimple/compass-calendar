import { expect, test } from "@playwright/test";
import {
  dispatchClick,
  dispatchFill,
  prepareGuestMeetingSetup,
  SETUP_WIZARD_FORWARD_BUTTON,
} from "./booking-harness";

const GUEST_GO_LIVE = "Publish your meeting page";

// The `/meet` landing link itself is covered by meet-landing.spec.ts. This
// starts where that link lands: a signed-out visitor on `/?meetingSetup=1`.
test("guest setup prefills a suggested address on step 1", async ({ page }) => {
  await prepareGuestMeetingSetup(page);

  const settingsDialog = page.getByRole("dialog", { name: "Settings" });
  await expect(settingsDialog.getByText(/^Step 1 of \d+$/)).toBeVisible({
    timeout: 15000,
  });
  const address = settingsDialog.getByLabel("Page address");
  await expect(address).not.toHaveValue("");
  await expect(address).toHaveValue(/^[a-z0-9-]+$/);
  await expect(
    settingsDialog.getByRole("button", { name: SETUP_WIZARD_FORWARD_BUTTON }),
  ).toBeVisible();
});

test("guest setup survives sign-up and fixes a taken address before going live", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const harness = await prepareGuestMeetingSetup(page, {
    takenSlug: "taken-name",
  });

  const settingsDialog = page.getByRole("dialog", { name: "Settings" });
  const address = settingsDialog.getByLabel("Page address");
  const continueButton = settingsDialog.getByRole("button", {
    name: SETUP_WIZARD_FORWARD_BUTTON,
  });

  await expect(settingsDialog.getByText(/^Step 1 of \d+$/)).toBeVisible({
    timeout: 15000,
  });
  await dispatchFill(address, "taken-name");
  await dispatchClick(continueButton);
  await expect(settingsDialog.getByText(/^Step 2 of \d+$/)).toBeVisible();
  await dispatchClick(continueButton);
  await expect(settingsDialog.getByText(/^Step 3 of \d+$/)).toBeVisible();
  await dispatchClick(continueButton);

  await expect(
    settingsDialog.getByRole("heading", { name: "Ready to go live" }),
  ).toBeVisible();
  await expect(
    settingsDialog.getByText("Your connected calendar, after sign-up"),
  ).toBeVisible();
  // The guest wizard is local only: nothing reaches the API before sign-up.
  expect(harness.putBodies).toEqual([]);

  await dispatchClick(
    settingsDialog.getByRole("button", { name: GUEST_GO_LIVE }),
  );
  await expect(settingsDialog).toBeHidden();
  await expect(
    page.getByRole("heading", { name: /nice to meet you/i }),
  ).toBeVisible();

  await harness.completeSignUp();

  await expect(
    settingsDialog.getByRole("heading", { name: "Ready to go live" }),
  ).toBeVisible({ timeout: 15000 });
  await expect(settingsDialog.getByText("Work (Google Meet)")).toBeVisible();

  await dispatchClick(
    settingsDialog.getByRole("button", { name: /Turn on and copy link/ }),
  );

  await expect(
    settingsDialog.getByRole("heading", { name: "Pick your address" }),
  ).toBeVisible();
  await expect(settingsDialog.getByRole("alert")).toHaveText(
    "That address is already taken. Try another.",
  );
  await expect(address).toBeFocused();
  expect(harness.putBodies).toHaveLength(1);
  expect(harness.putBodies[0]).toMatchObject({
    enabled: true,
    slug: "taken-name",
  });

  await dispatchFill(address, "free-name");
  await dispatchClick(continueButton);
  await expect(settingsDialog.getByText(/^Step 2 of \d+$/)).toBeVisible();
  expect(harness.putBodies[1]).toMatchObject({
    enabled: false,
    slug: "free-name",
  });
  await dispatchClick(continueButton);
  await dispatchClick(continueButton);
  await dispatchClick(
    settingsDialog.getByRole("button", { name: /Turn on and copy link/ }),
  );

  await expect(
    page.getByText("Your meeting page is live. Link copied."),
  ).toBeVisible();
  expect(harness.putBodies.at(-1)).toMatchObject({
    enabled: true,
    slug: "free-name",
  });
  await expect(
    settingsDialog.getByRole("textbox", { name: "Meeting link" }),
  ).toHaveValue("https://compasscalendar.com/meet/free-name");
  // Go-live success is the only thing that clears the guest draft.
  expect(
    await page.evaluate(() =>
      localStorage.getItem("compass.booking.guest-meeting-setup-draft"),
    ),
  ).toBeNull();
});

test.describe("on a phone", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "userAgentData", {
        configurable: true,
        value: { mobile: true },
      });
    });
  });

  for (const scenario of [
    {
      status: "awaiting_checkout",
      name: "a phone visitor publishes after starting a card-free trial",
    },
    {
      status: "expired",
      name: "an expired phone host must subscribe before publishing",
    },
  ] as const) {
    test(scenario.name, async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const harness = await prepareGuestMeetingSetup(page, {
        trial: scenario.status,
      });

      // The meeting page fills the screen: no Settings modal, no mobile gate.
      const meetPage = page.getByRole("main");
      await expect(
        meetPage.getByRole("heading", { name: "Your meeting page" }),
      ).toBeVisible({ timeout: 15000 });
      await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(
        0,
      );
      await expect(meetPage.getByText(/^Step 1 of \d+$/)).toBeVisible();

      const continueButton = meetPage.getByRole("button", {
        name: SETUP_WIZARD_FORWARD_BUTTON,
      });
      await dispatchClick(continueButton);
      await expect(meetPage.getByText(/^Step 2 of \d+$/)).toBeVisible();
      await dispatchClick(continueButton);
      await expect(meetPage.getByText(/^Step 3 of \d+$/)).toBeVisible();
      await dispatchClick(continueButton);
      await dispatchClick(
        meetPage.getByRole("button", { name: GUEST_GO_LIVE }),
      );
      await expect(
        page.getByRole("heading", { name: /nice to meet you/i }),
      ).toBeVisible();

      await harness.completeSignUp();

      await expect(
        meetPage.getByRole("heading", { name: "Ready to go live" }),
      ).toBeVisible({ timeout: 15000 });
      const publish = meetPage.getByRole("button", {
        name: /Turn on and copy link/,
      });
      await dispatchClick(publish);

      if (scenario.status === "expired") {
        const subscribe = page.getByRole("dialog", {
          name: "Subscribe to keep using Compass",
        });
        await expect(subscribe).toBeVisible();
        await expect(
          subscribe.getByRole("button", { name: "Subscribe", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Start free trial" }),
        ).toHaveCount(0);
        expect(harness.putBodies).toEqual([]);
        expect(harness.billingActions).toEqual([]);
        await subscribe
          .getByRole("button", { name: "Subscribe", exact: true })
          .click();
        await expect(
          subscribe.getByRole("button", { name: "Back" }),
        ).toBeVisible();
        expect(harness.putBodies).toEqual([]);
        return;
      }
      const trial = page.getByRole("dialog", {
        name: "Start your 7-day free trial",
      });
      await expect(trial).toBeVisible();
      expect(harness.putBodies).toEqual([]);
      expect(harness.billingActions).toEqual([]);
      await trial.getByRole("button", { name: "Start free trial" }).click();
      await expect(trial).toBeHidden();
      expect(harness.billingActions).toEqual(["trial"]);
      expect(harness.putBodies).toEqual([]);
      await dispatchClick(publish);
      await expect(
        page.getByText("Your meeting page is live. Link copied."),
      ).toBeVisible();
      await expect(
        meetPage.getByRole("textbox", { name: "Meeting link" }),
      ).toHaveValue(/^https:\/\/compasscalendar\.com\/meet\//);
    });
  }
});
