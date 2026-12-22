import { expect, test } from "@playwright/test";
import {
  buildBookableSlot,
  formatSlotButtonLabel,
  preparePublicBookingPage,
  publicBookingAppUrl,
} from "./booking-harness";

// The host's site: a real loopback origin other than the booking app's
// (`127.0.0.1` vs `localhost`). A route-fulfilled page has no address, so
// Chromium's local network rules would block it from framing localhost.
function hostSiteUrl(): string {
  const url = new URL(publicBookingAppUrl("/meet"));
  url.hostname = "127.0.0.1";
  return url.href;
}

test.describe("public booking page in a host's iframe", () => {
  test("books inside the frame and sends exit links to a new tab", async ({
    page,
  }) => {
    const { slotStart } = buildBookableSlot();
    await preparePublicBookingPage(page);

    // The snippet from Copy inline embed, pasted into another origin's page.
    await page.goto(hostSiteUrl(), { waitUntil: "domcontentloaded" });
    await page.setContent(
      `<!doctype html><html><body><h1>My coaching site</h1><iframe src="${publicBookingAppUrl("/meet/tylerdane")}" title="Book a time" style="width:100%;min-height:720px;border:0"></iframe></body></html>`,
    );
    const hostUrl = page.url();

    const frame = page.getByTitle("Book a time").contentFrame();
    await expect(
      frame.getByRole("heading", { name: "Meet with Tyler Dane" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      frame.getByRole("link", { name: "Make your own free booking page" }),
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
    expect(page.url()).toBe(hostUrl);
  });
});
