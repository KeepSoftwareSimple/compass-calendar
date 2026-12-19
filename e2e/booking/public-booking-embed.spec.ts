import { expect, test } from "@playwright/test";
import {
  buildBookableSlot,
  formatSlotButtonLabel,
  preparePublicBookingPage,
  publicBookingAppUrl,
} from "./booking-harness";

// Another origin than the booking app (localhost), over http like the test
// servers, so Chromium neither blocks the frame as mixed content nor as a
// public page reaching into the private network.
const HOST_SITE_URL = "http://127.0.0.1:4599/my-site";

test.describe("public booking page in a host's iframe", () => {
  test("books inside the frame and sends exit links to a new tab", async ({
    page,
  }) => {
    const { slotStart } = buildBookableSlot();
    await preparePublicBookingPage(page);

    // The snippet from Copy inline embed, on another origin.
    await page.route(HOST_SITE_URL, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><html><body><h1>My coaching site</h1><iframe src="${publicBookingAppUrl("/meet/tylerdane")}" title="Book a time" style="width:100%;min-height:720px;border:0"></iframe></body></html>`,
      }),
    );
    await page.goto(HOST_SITE_URL, { waitUntil: "domcontentloaded" });

    const frame = page.getByTitle("Book a time").contentFrame();
    await expect(
      frame.getByRole("heading", { name: "Meet with Tyler Dane" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      frame.getByRole("link", { name: "Set up your own meeting page" }),
    ).toHaveAttribute("target", "_blank");

    await frame
      .getByRole("button", { name: formatSlotButtonLabel(slotStart) })
      .click();
    await frame.getByLabel("Name").fill("Guest User");
    await frame.getByLabel("Email").fill("guest@example.com");
    await frame.getByRole("button", { name: "Confirm meeting" }).click();

    await expect(
      frame.getByRole("link", { name: "Cancel this meeting" }),
    ).toHaveAttribute("target", "_blank");
    await expect(
      frame.getByRole("link", { name: "Reschedule this meeting" }),
    ).toHaveAttribute("target", "_blank");
    await expect(page).toHaveURL(HOST_SITE_URL);
  });
});
