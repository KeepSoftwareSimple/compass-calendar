import { expect, type Page, type TestInfo, test } from "@playwright/test";
import {
  buildEventFixture,
  prepareSignedInGooglePage,
} from "../attendees/attendee-harness";
import {
  buildBookableSlot,
  buildSameDaySiblingSlot,
  formatSlotButtonLabel,
  prepareGuestMeetingSetup,
  preparePublicBookingCancelPage,
  preparePublicBookingPage,
  preparePublicBookingReschedulePage,
  SETUP_WIZARD_FORWARD_BUTTON,
} from "../booking/booking-harness";

// Runs only in the iphone-webkit and android-chromium projects
// (playwright.config.ts): real phone device profiles, WebKit included, so a
// change that breaks the key phone flows fails before it merges. Each test
// taps through one flow and checks what tends to break on a phone: sideways
// scrolling, tap targets, and fields small enough to make iOS Safari zoom.

const MIN_TAP_TARGET_PX = 44;
const MIN_FIELD_FONT_PX = 16;

test.beforeEach(async ({ page, browserName }) => {
  // Android Chrome reports userAgentData.mobile = true, but an emulated
  // device only changes the user agent string. Match the real phone.
  if (browserName === "chromium") {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "userAgentData", {
        configurable: true,
        value: { mobile: true },
      });
    });
  }
});

/** The page must not scroll sideways at phone width. */
const expectNoSideScroll = async (page: Page) => {
  const overflowX = await page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  expect(overflowX, "page scrolls sideways").toBeLessThanOrEqual(1);
};

/** iOS Safari zooms into a focused field whose text is under 16px. */
const expectFieldsDoNotZoom = async (page: Page) => {
  const small = await page.evaluate((minPx) => {
    const fields = document.querySelectorAll<HTMLElement>(
      "input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea",
    );
    return Array.from(fields)
      .filter((field) => field.getClientRects().length > 0)
      .filter(
        (field) => Number.parseFloat(getComputedStyle(field).fontSize) < minPx,
      )
      .map((field) => {
        const name =
          field.getAttribute("aria-label") ??
          (field as HTMLInputElement).labels?.[0]?.textContent?.trim() ??
          field.tagName;
        return `${name}: ${getComputedStyle(field).fontSize}`;
      });
  }, MIN_FIELD_FONT_PX);
  expect(small, "fields under 16px make iOS Safari zoom").toEqual([]);
};

const expectTapTarget = async (locator: import("@playwright/test").Locator) => {
  const box = await locator.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
};

/** Keyboard key labels (Esc, Enter) mean nothing on a phone. */
const expectNoKeyLabels = async (page: Page) => {
  const shown = await page.evaluate(() =>
    Array.from(document.querySelectorAll("body *"))
      .filter((el) => el.children.length === 0)
      .filter((el) =>
        /^(Esc|Enter|⌘|Ctrl|⌃)$/.test(el.textContent?.trim() ?? ""),
      )
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => el.textContent?.trim()),
  );
  // TEMP-SHOTS: remove before merge.
  console.log(
    "DIAG coarse",
    await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
    await page.evaluate(() => matchMedia("(any-pointer: fine)").matches),
  );
  expect(shown, "keyboard key labels shown on a phone").toEqual([]);
};

/**
 * Headings take focus from code so screen readers announce them. They must
 * not show a box: guests open cancel and reschedule from a link, and phones
 * drew a ring around the heading there.
 */
const expectNoFocusBox = async (
  heading: import("@playwright/test").Locator,
) => {
  await expect(heading).toBeFocused();
  const style = await heading.evaluate((el) => {
    const computed = getComputedStyle(el);
    return {
      boxShadow: computed.boxShadow,
      outline:
        computed.outlineStyle === "none" ? "none" : computed.outlineWidth,
    };
  });
  expect(style).toEqual({ boxShadow: "none", outline: "none" });
};

/** Saves a full-page picture for the CI artifact, so a person can look. */
const snap = async (page: Page, testInfo: TestInfo, name: string) => {
  // Let fade-ins finish so the picture shows the settled screen.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  await page.screenshot({
    path: testInfo.outputPath(`${testInfo.project.name}-${name}.png`),
    fullPage: true,
  });
  // TEMP-SHOTS: remove before merge.
  const jpeg = await page.screenshot({
    type: "jpeg",
    quality: 40,
    fullPage: true,
    scale: "css",
  });
  console.log(
    `SHOT ${testInfo.project.name}-${name} ${jpeg.toString("base64")}`,
  );
};

test.describe("guest booking on a phone", () => {
  test("a guest picks a time, books, and sees the confirmation", async ({
    page,
  }, testInfo) => {
    const { slotStart } = buildBookableSlot();
    const captured = await preparePublicBookingPage(page);
    await expectNoSideScroll(page);
    await snap(page, testInfo, "booking-picker");

    const slot = page.getByRole("button", {
      name: formatSlotButtonLabel(slotStart),
    });
    await expectTapTarget(slot);
    await slot.tap();

    await expect(
      page.getByRole("heading", { name: "Your details" }),
    ).toBeVisible();
    await page.getByLabel("Name").tap();
    await page.getByLabel("Name").fill("Guest User");
    await page.getByLabel("Email").fill("guest@example.com");
    await expectFieldsDoNotZoom(page);
    await expectNoSideScroll(page);
    await snap(page, testInfo, "booking-details");

    const confirm = page.getByRole("button", { name: "Confirm meeting" });
    await expectTapTarget(confirm);
    await confirm.tap();

    await expect(
      page.getByRole("heading", { name: "You're meeting with Tyler Dane" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Reschedule this meeting" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Cancel this meeting" }),
    ).toBeVisible();
    await expectNoSideScroll(page);
    await snap(page, testInfo, "booking-confirmed");
    expect(captured.reservationPosts).toHaveLength(1);
  });

  test("a shared-times link books the same way", async ({ page }) => {
    const { slotStart } = buildBookableSlot();
    const captured = await preparePublicBookingPage(page, {
      search: "?once=phone-test-link",
    });
    await expectNoSideScroll(page);
    await page
      .getByRole("button", { name: formatSlotButtonLabel(slotStart) })
      .tap();
    await page.getByLabel("Name").fill("Guest User");
    await page.getByLabel("Email").fill("guest@example.com");
    await page.getByRole("button", { name: "Confirm meeting" }).tap();
    await expect(
      page.getByRole("heading", { name: "You're meeting with Tyler Dane" }),
    ).toBeVisible();
    expect(captured.reservationPosts).toHaveLength(1);
    expect(captured.reservationPosts[0]).toMatchObject({
      oneTimeToken: "phone-test-link",
    });
  });

  test("a paid booking hands off to Stripe Checkout", async ({
    page,
  }, testInfo) => {
    const slot = buildBookableSlot(60);
    await preparePublicBookingPage(page, {
      meetingTypes: [
        {
          id: "type-deep",
          label: "Deep dive",
          durationMinutes: 60,
          paymentPrice: { amountMinor: 7500, currency: "usd" },
        } as { id: string; label: string; durationMinutes: number },
      ],
      slots: [slot],
    });
    const paymentBodies: unknown[] = [];
    await page.route("**/api/booking/pages/*/payment", (route) => {
      paymentBodies.push(route.request().postDataJSON());
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_phone",
        }),
      });
    });
    await page.route("https://checkout.stripe.com/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<h1>Stripe Checkout stub</h1>",
      }),
    );

    await page
      .getByRole("button", { name: formatSlotButtonLabel(slot.slotStart) })
      .tap();
    await page.getByLabel("Name").fill("Guest User");
    await page.getByLabel("Email").fill("guest@example.com");
    await expectFieldsDoNotZoom(page);
    await expectNoSideScroll(page);
    await snap(page, testInfo, "paid-details");

    const pay = page.getByRole("button", { name: "Pay $75.00 with Stripe" });
    await expectTapTarget(pay);
    await pay.tap();

    await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//);
    expect(paymentBodies).toHaveLength(1);
  });

  test("a guest reschedules from the reschedule link", async ({
    page,
  }, testInfo) => {
    const current = buildBookableSlot();
    const next = buildSameDaySiblingSlot(current);
    const captured = await preparePublicBookingReschedulePage(page, {
      slots: [current, next],
    });
    await expectNoFocusBox(
      page.getByRole("heading", {
        name: "Reschedule your meeting with Tyler Dane",
      }),
    );
    await expectNoSideScroll(page);
    await snap(page, testInfo, "reschedule");

    await page
      .getByRole("button", { name: formatSlotButtonLabel(next.slotStart) })
      .tap();
    const confirm = page.getByRole("button", { name: "Confirm" });
    await expectTapTarget(confirm);
    await confirm.tap();
    await expect(
      page.getByRole("heading", { name: "You're meeting with Tyler Dane" }),
    ).toBeVisible();
    expect(captured.reschedulePosts).toHaveLength(1);
  });

  test("a guest cancels from the cancel link", async ({ page }, testInfo) => {
    const captured = await preparePublicBookingCancelPage(page);
    await expectNoFocusBox(
      page.getByRole("heading", { name: "Cancel this meeting?" }),
    );
    await expectFieldsDoNotZoom(page);
    await expectNoSideScroll(page);
    await snap(page, testInfo, "cancel");

    const cancel = page.getByRole("button", { name: "Cancel this meeting" });
    await expectTapTarget(cancel);
    await cancel.tap();
    await expect(
      page.getByRole("heading", { name: "Meeting canceled" }),
    ).toBeVisible();
    expect(captured.cancelPosts).toHaveLength(1);
  });
});

test.describe("hosts on a phone", () => {
  test("a new host sets up a meeting page and signs up", async ({
    page,
  }, testInfo) => {
    const harness = await prepareGuestMeetingSetup(page, {
      trial: "awaiting_checkout",
    });
    const meetPage = page.getByRole("main");
    await expect(
      meetPage.getByRole("heading", { name: "Your meeting page" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(meetPage.getByText(/^Step 1 of \d+$/)).toBeVisible();
    await expectFieldsDoNotZoom(page);
    await expectNoSideScroll(page);
    await snap(page, testInfo, "setup-step-1");

    const forward = meetPage.getByRole("button", {
      name: SETUP_WIZARD_FORWARD_BUTTON,
    });
    await expectTapTarget(forward);
    await forward.tap();
    await expect(meetPage.getByText(/^Step 2 of \d+$/)).toBeVisible();
    await expectNoKeyLabels(page);
    await expectFieldsDoNotZoom(page);
    await expectNoSideScroll(page);
    await snap(page, testInfo, "setup-step-2");
    await forward.tap();
    await expect(meetPage.getByText(/^Step 3 of \d+$/)).toBeVisible();
    await expectNoSideScroll(page);
    await snap(page, testInfo, "setup-step-3");
    await forward.tap();

    await meetPage
      .getByRole("button", { name: "Publish your meeting page" })
      .tap();
    await expect(
      page.getByRole("heading", { name: /nice to meet you/i }),
    ).toBeVisible();
    await expectNoSideScroll(page);
    await snap(page, testInfo, "setup-signup");

    await harness.completeSignUp();
    await expect(
      meetPage.getByRole("heading", { name: "Ready to go live" }),
    ).toBeVisible({ timeout: 15000 });
    await expectNoSideScroll(page);
    await snap(page, testInfo, "setup-ready");
  });
});

test.describe("Compass Calendar on a phone", () => {
  test("a signed-out visitor gets the sign-up card", async ({
    page,
  }, testInfo) => {
    await page.goto("/week", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "See your day in Compass" }),
    ).toBeVisible({ timeout: 15000 });
    await expectNoSideScroll(page);
    await snap(page, testInfo, "calendar-signed-out");
    const signUp = page.getByRole("button", { name: "Sign up free" });
    await expectTapTarget(signUp);
    await signUp.tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectFieldsDoNotZoom(page);
    await snap(page, testInfo, "calendar-signup");
  });

  test("a signed-in user sees today's events and steps through days", async ({
    page,
  }, testInfo) => {
    await prepareSignedInGooglePage(page, {
      events: [
        buildEventFixture({ id: "phone-event", title: "Phone standup" }),
      ],
      waitForDesktopShell: false,
    });
    const day = page.getByRole("region", { name: "Your day" });
    await expect(day.getByText("Phone standup")).toBeVisible({
      timeout: 15000,
    });
    await expect(day.getByRole("heading", { name: /^Today, / })).toBeVisible();
    await expectNoSideScroll(page);
    await snap(page, testInfo, "calendar-today");

    const next = day.getByRole("button", { name: "Next day" });
    await expectTapTarget(next);
    await next.tap();
    await expect(day.getByRole("heading", { name: /^Today, / })).toHaveCount(0);
    await day.getByRole("button", { name: "Back to today" }).tap();
    await expect(day.getByText("Phone standup")).toBeVisible();
  });
});
