import { devices, expect, test } from "@playwright/test";
import { prepareGuestMeetingSetup } from "./booking-harness";

test.use({
  viewport: { width: 390, height: 844 },
  userAgent: devices["Pixel 7"].userAgent,
  isMobile: true,
  hasTouch: true,
});

test("Calendly guide leads to a read-only import, review and safe cutover", async ({
  page,
}) => {
  const harness = await prepareGuestMeetingSetup(page, { standalone: true });
  await page.route("**/api/booking/import/calendly-link", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      link: "calendly.com/example",
    });
    await route.fulfill({
      json: {
        meetingTypes: [
          {
            label: "Consultation",
            durationMinutes: 30,
            calendlyDurationMinutes: 30,
          },
          {
            label: "Discovery",
            durationMinutes: 15,
            calendlyDurationMinutes: 15,
          },
        ],
        skippedEventTypes: ["Group workshop"],
        weeklyAvailability: [],
        timeZone: null,
        meetingBufferMinutes: 0,
        meetingLocation: null,
        guestQuestion: null,
      },
    });
  });
  await page.goto("/for/calendly-users");
  await page
    .getByRole("link", { name: "Import my Calendly meetings" })
    .first()
    .click();
  const main = page.getByRole("main");
  const link = main.getByLabel("Your Calendly link");
  await expect(link).toBeVisible();
  await link.fill("calendly.com/example");
  await link.press("Enter");
  await expect(
    main.getByRole("heading", { name: "Review your Calendly import" }),
  ).toBeVisible();
  await expect(
    main.getByText(/Payment prices, date-specific hours and days off/),
  ).toBeVisible();
  await expect(main.getByText(/Group workshop/)).toBeVisible();
  await expect(
    main.getByRole("heading", { name: "Pick your address" }),
  ).toBeVisible();
  await main.getByRole("button", { name: "Use imported draft" }).click();
  await main.getByLabel("Page address").fill("migration-qa");
  await main.getByRole("button", { name: "Use this address" }).click();
  await main.getByRole("button", { name: "Continue", exact: true }).click();
  await main.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    main.getByRole("button", { name: "Publish your meeting page" }),
  ).toBeVisible();
  await expect(main.getByText("Consultation, 30 min")).toBeVisible();
  await expect(main.getByText("Discovery, 15 min")).toBeVisible();
  await expect(
    main.getByText(/Keep your existing Calendly links/),
  ).toBeVisible();
  await expect(
    main.getByRole("link", { name: /Try a sample booking/ }),
  ).toHaveAttribute("href", "/meet#booking-example");
  expect(harness.putBodies).toEqual([]);
});
