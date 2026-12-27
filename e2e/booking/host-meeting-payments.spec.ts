import { devices, expect, test } from "@playwright/test";
import {
  prepareSignedInBookingSettingsPage,
  restoreSignedInBookingSettingsSession,
} from "./booking-harness";

const meetingTypes = [
  { id: "default", label: "Consultation", durationMinutes: 45 },
];

test.describe("mobile host", () => {
  const pixel = devices["Pixel 7"];
  test.use({
    viewport: pixel.viewport,
    userAgent: pixel.userAgent,
    deviceScaleFactor: pixel.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
  });
  test("a free host can publish and share, then prepare a paid-booking trial without starting the clock", async ({
    page,
  }) => {
    const harness = await prepareSignedInBookingSettingsPage(page, {
      standalone: true,
      configured: false,
      billing: "free",
      payments: "not_connected",
    });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Use this address" }).click();
    await main.getByRole("button", { name: "Continue", exact: true }).click();
    await main.getByRole("button", { name: "Continue", exact: true }).click();
    await main.getByRole("button", { name: "Turn on and copy link" }).click();
    await expect(
      main.getByRole("button", { name: "Copy meeting link" }),
    ).toBeVisible();
    await expect(
      main.getByRole("link", { name: "Open meeting page" }),
    ).toHaveAttribute("href", "https://compasscalendar.com/meet/hostuser");
    const payments = main.getByRole("region", { name: "Payments" });
    await expect(payments).toContainText("Try paid bookings free for 30 days");
    await expect(
      payments.getByRole("button", { name: "Connect Stripe" }),
    ).toBeVisible();
    await expect(
      payments.getByRole("button", { name: "Start paid-booking trial" }),
    ).toHaveCount(0);
    await expect(payments).toContainText(
      "You can leave and come back here to finish setup",
    );
    expect(harness.paymentActions).toEqual([]);
    expect(harness.putBodies.at(-1)?.enabled).toBe(true);
  });
});

test("a Pro host can start mocked Stripe onboarding", async ({ page }) => {
  await page.route("https://connect.stripe.com/**", (route) =>
    route.fulfill({ status: 200, body: "Mock Stripe onboarding" }),
  );
  const harness = await prepareSignedInBookingSettingsPage(page, {
    standalone: true,
    billing: "pro",
    payments: "not_connected",
    meetingTypes,
  });
  await page.getByRole("button", { name: "Connect Stripe" }).click();
  await expect(page).toHaveURL("https://connect.stripe.com/setup/e2e");
  await expect(page.getByText("Mock Stripe onboarding")).toBeVisible();
  expect(harness.paymentActions).toEqual(["onboard"]);
  expect(harness.putBodies).toEqual([]);
});

test("a Pro host saves the exact entered price and cancellation policy", async ({
  page,
}) => {
  const harness = await prepareSignedInBookingSettingsPage(page, {
    standalone: true,
    billing: "pro",
    payments: "ready",
    meetingTypes,
  });
  const main = page.getByRole("main");
  await expect(
    main.getByText("Stripe connected", { exact: true }),
  ).toBeVisible();
  await expect(
    main.getByText(/does not automatically refund the guest/),
  ).toBeVisible();
  const price = main.getByLabel("Consultation price (USD)");
  const save = main.getByRole("button", { name: "Save changes" });
  await price.fill("75.00");
  const preview = main.getByRole("link", {
    name: "Preview Consultation booking page",
  });
  await expect(main.getByText("Consultation checkout preview")).toBeVisible();
  await expect(main.getByText(/pays \$75.00 USD on Stripe/)).toBeVisible();
  await expect(
    main.getByText("Save changes before sharing this price."),
  ).toBeVisible();
  await expect(preview).toHaveCount(0);
  await save.click();
  await expect
    .poll(() => harness.putBodies.at(-1)?.meetingTypes)
    .toMatchObject([
      { id: "default", paymentPrice: { amountMinor: 7500, currency: "usd" } },
    ]);
  await expect(preview).toHaveAttribute(
    "href",
    "https://compasscalendar.com/meet/hostuser?type=default",
  );
  await expect(preview).toHaveAttribute("target", "_blank");
  await expect(
    main.getByText(/No payment is made by opening the page/),
  ).toBeVisible();
  expect(harness.paymentActions).toEqual([]);
  const policy = main.getByLabel("Consultation cancellation policy");
  await policy.fill("Full refund up to 24 hours before the meeting.");
  await save.click();
  await expect
    .poll(() => harness.putBodies.at(-1)?.meetingTypes)
    .toMatchObject([
      {
        id: "default",
        cancellationPolicy: "Full refund up to 24 hours before the meeting.",
      },
    ]);
  const writes = harness.putBodies.length;
  await price.fill("0.49");
  await expect(price).toHaveAttribute("aria-invalid", "true");
  await save.click();
  await expect(
    main.getByText("Correct the highlighted payment settings before saving."),
  ).toBeVisible();
  await expect(price).toBeFocused();
  expect(harness.putBodies).toHaveLength(writes);
  // Replacing an existing price can temporarily empty the input; the
  // saved refund policy must not disappear when the new price is entered.
  await price.fill("");
  await price.fill("100.00");
  await expect(policy).toHaveValue(
    "Full refund up to 24 hours before the meeting.",
  );
  await policy.fill("x".repeat(281));
  await expect(policy).toHaveAttribute("aria-invalid", "true");
  await save.click();
  await expect(
    main.getByText("Correct the highlighted payment settings before saving."),
  ).toBeVisible();
  await expect(policy).toBeFocused();
  expect(harness.putBodies).toHaveLength(writes);
  await policy.fill("Refunds until 24 hours before the meeting.");
  await save.click();
  await expect.poll(() => harness.putBodies.length).toBe(writes + 1);
  expect(harness.putBodies.at(-1)?.meetingTypes).toMatchObject([
    {
      id: "default",
      paymentPrice: { amountMinor: 10000, currency: "usd" },
      cancellationPolicy: "Refunds until 24 hours before the meeting.",
    },
  ]);
  // Clearing a price deliberately removes the paid-only cancellation policy.
  await price.fill("");
  await save.click();
  await expect.poll(() => harness.putBodies.length).toBe(writes + 2);
  expect(harness.putBodies.at(-1)?.meetingTypes).toEqual([
    { id: "default", label: "Consultation", durationMinutes: 45 },
  ]);
});

test("keyboard save submits the currently typed price", async ({ page }) => {
  const harness = await prepareSignedInBookingSettingsPage(page, {
    billing: "pro",
    payments: "ready",
    meetingTypes,
  });
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByLabel("Consultation price (USD)").fill("123.45");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect.poll(() => harness.putBodies.length).toBe(1);
  expect(harness.putBodies[0]?.meetingTypes).toMatchObject([
    { id: "default", paymentPrice: { amountMinor: 12345, currency: "usd" } },
  ]);
  const policy = settings.getByLabel("Consultation cancellation policy");
  await policy.fill("Refund within 24 hours of booking.");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect.poll(() => harness.putBodies.length).toBe(2);
  expect(harness.putBodies[1]?.meetingTypes).toMatchObject([
    {
      id: "default",
      paymentPrice: { amountMinor: 12345, currency: "usd" },
      cancellationPolicy: "Refund within 24 hours of booking.",
    },
  ]);
});

test("incomplete Stripe setup does not let a host enter a price", async ({
  page,
}) => {
  await prepareSignedInBookingSettingsPage(page, {
    standalone: true,
    billing: "pro",
    payments: "setup_required",
    meetingTypes,
  });
  const main = page.getByRole("main");
  await expect(
    main.getByText(/Stripe is connected but cannot accept card payments yet/),
  ).toBeVisible();
  await expect(
    main.getByRole("button", { name: "Finish Stripe setup" }),
  ).toBeVisible();
  await expect(main.getByLabel("Consultation price (USD)")).toHaveCount(0);
});

test("a verified free host can activate one paid-booking trial, save a price, and reload without starting a Calendar trial", async ({
  page,
}) => {
  const harness = await prepareSignedInBookingSettingsPage(page, {
    standalone: true,
    billing: "free",
    payments: "ready",
    meetingTypes,
  });
  const main = page.getByRole("main");
  const payments = main.getByRole("region", { name: "Payments" });
  const start = payments.getByRole("button", {
    name: "Start paid-booking trial",
  });
  await expect(start).toBeVisible();
  await expect(main.getByLabel("Consultation price (USD)")).toHaveCount(0);
  await start.click();
  await expect(payments).toContainText("Free paid-booking trial ends");
  await expect(payments).toContainText("You won't be charged automatically");
  await expect(payments).toContainText(
    "Your free meeting types and existing bookings stay available",
  );
  await expect(start).toHaveCount(0);
  await main.getByLabel("Consultation price (USD)").fill("75.00");
  await main.getByRole("button", { name: "Save changes" }).click();
  await expect
    .poll(() => harness.putBodies.at(-1)?.meetingTypes)
    .toMatchObject([
      { id: "default", paymentPrice: { amountMinor: 7500, currency: "usd" } },
    ]);
  await page.reload({ waitUntil: "domcontentloaded" });
  // The host remains signed in; this mocked harness has to restore the session
  // bridge after a full reload, while server trial/price state stays untouched.
  await restoreSignedInBookingSettingsSession(page, harness.hostMetadata);
  await page.keyboard.press("Escape");
  await expect(payments).toContainText("Free paid-booking trial ends");
  await expect(main.getByLabel("Consultation price (USD)")).toHaveValue(
    "75.00",
  );
  await expect(start).toHaveCount(0);
  await expect(
    main.getByRole("link", { name: "Preview Consultation booking page" }),
  ).toHaveAttribute(
    "href",
    "https://compasscalendar.com/meet/hostuser?type=default",
  );
  expect(harness.paymentActions).toEqual(["trial"]);
});

test("a blocked published page does not advertise a paid preview link", async ({
  page,
}) => {
  const paidMeetingType = {
    ...meetingTypes[0]!,
    paymentPrice: { amountMinor: 7500, currency: "usd" },
  };
  const harness = await prepareSignedInBookingSettingsPage(page, {
    standalone: true,
    billing: "pro",
    payments: "ready",
    pageStatus: { bookable: false, reasons: [] },
    meetingTypes: [paidMeetingType],
  });
  const main = page.getByRole("main");
  await expect(main.getByText("Consultation checkout preview")).toBeVisible();
  await expect(
    main.getByText("Check your meeting page status before sharing this price."),
  ).toBeVisible();
  await expect(
    main.getByRole("link", { name: "Preview Consultation booking page" }),
  ).toHaveCount(0);
  expect(harness.paymentActions).toEqual([]);
});
