import { devices, expect, test } from "@playwright/test";
import { prepareGuestMeetingSetup } from "./booking-harness";

for (const device of ["Desktop Chrome", "Pixel 7"] as const) {
  test.describe(device, () => {
    const { viewport, userAgent, isMobile, hasTouch } = devices[device];
    test.use({ viewport, userAgent, isMobile, hasTouch });

    test("homepage paid offer opens the paid booking wizard", async ({
      page,
    }) => {
      const harness = await prepareGuestMeetingSetup(page, {
        standalone: true,
      });
      await page.evaluate(() => {
        localStorage.removeItem("compass.booking.guest-meeting-setup-draft");
        localStorage.removeItem(
          "compass.booking.guest-meeting-setup-ready-to-publish",
        );
      });
      await page.goto("/?utm_source=qa");
      const cta = page.getByRole("link", { name: "Try paid bookings free" });
      await expect(cta).toHaveAttribute(
        "href",
        "/meetings?meetingSetup=1&from=homepage_paid_setup&utm_source=qa",
      );
      await cta.click();
      await expect(page).toHaveURL(/\/meetings(?:[?#]|$)/);
      const main = page.getByRole("main");
      await expect(
        main.getByRole("heading", { name: "Pick your address" }),
      ).toBeVisible();
      await main.getByLabel("Page address").fill("homepage-paid-qa");
      await main.getByRole("button", { name: "Use this address" }).click();
      await main.getByRole("button", { name: "Continue", exact: true }).click();
      await main.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        main.getByText(
          /connect Stripe and start your 30-day paid-booking trial if eligible/,
        ),
      ).toBeVisible();
      await expect(
        main.getByText("One free booking link. No card required."),
      ).toBeVisible();
      expect(harness.putBodies).toEqual([]);
      expect(harness.billingActions).toEqual([]);
    });
  });
}
