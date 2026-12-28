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

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`guest setup replaces step headings on Back (${reducedMotion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    const harness = await prepareGuestMeetingSetup(page);
    const settingsDialog = page.getByRole("dialog", { name: "Settings" });
    const addressHeading = settingsDialog.getByRole("heading", {
      name: "Pick your address",
    });
    const hoursHeading = settingsDialog.getByRole("heading", {
      name: "When can people meet with you?",
    });
    const address = settingsDialog.getByLabel("Page address");
    const continueButton = settingsDialog.getByRole("button", {
      name: SETUP_WIZARD_FORWARD_BUTTON,
    });

    await expect(addressHeading).toHaveCount(1);
    await dispatchFill(address, "wizard-back-proof");
    for (let round = 0; round < 2; round++) {
      await dispatchClick(continueButton);
      await expect(hoursHeading).toHaveCount(1);
      await expect(addressHeading).toHaveCount(0);
      await dispatchClick(settingsDialog.getByRole("button", { name: "Back" }));
      await expect(addressHeading).toHaveCount(1);
      await expect(hoursHeading).toHaveCount(0);
      await expect(address).toHaveValue("wizard-back-proof");
    }
    // Navigating the guest draft must never publish it.
    expect(harness.putBodies).toEqual([]);
  });
}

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
      name: "a phone visitor publishes without starting a Calendar trial",
    },
    {
      status: "expired",
      name: "an expired phone host can publish a free booking link",
    },
  ] as const) {
    test(scenario.name, async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const harness = await prepareGuestMeetingSetup(page, {
        trial: scenario.status,
      });

      // The meeting page fills the screen: no Settings modal, no phone day view.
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

      await expect(
        page.getByRole("dialog", { name: /Start your 7-day trial/ }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("dialog", { name: /Subscribe to keep using Compass/ }),
      ).toHaveCount(0);
      await expect(
        page.getByText("Your meeting page is live. Link copied."),
      ).toBeVisible();
      await expect(
        meetPage.getByRole("textbox", { name: "Meeting link" }),
      ).toHaveValue(/^https:\/\/compasscalendar\.com\/meet\//);
      expect(harness.billingActions).toEqual([]);
      expect(harness.putBodies).toHaveLength(1);
    });
  }
});

// Refreshing after picking a link should not send a visitor back to step one.
test("a guest resumes intermediate setup after reload without publishing", async ({
  page,
}) => {
  const harness = await prepareGuestMeetingSetup(page, { standalone: true });
  const main = page.getByRole("main");
  await main.getByLabel("Page address").fill("resume-setup-qa");
  await main.getByRole("button", { name: "Use this address" }).click();
  await expect(
    main.getByRole("heading", { name: "When can people meet with you?" }),
  ).toBeVisible();
  await main.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    main.getByRole("heading", { name: "How long is a meeting?" }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Resume meeting setup" }).click();
  await expect(
    main.getByRole("heading", { name: "How long is a meeting?" }),
  ).toBeVisible();
  await main.getByRole("button", { name: "Back" }).click();
  await main.getByRole("button", { name: "Back" }).click();
  await expect(main.getByLabel("Page address")).toHaveValue("resume-setup-qa");
  expect(harness.putBodies).toEqual([]);
  expect(harness.billingActions).toEqual([]);
});
