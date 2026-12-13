import { expect, test } from "@playwright/test";
import { publicBookingAppUrl } from "../booking/booking-harness";

test.use({
  storageState: { cookies: [], origins: [] },
});

test.describe("Compass product menu", () => {
  test("homepage masthead opens the menu with Calendar marked current", async ({
    page,
  }) => {
    await page.goto("/?utm_campaign=menu-test");
    const trigger = page.getByRole("banner").getByRole("button", {
      name: /COMPASS/i,
    });
    await trigger.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Calendar" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(menu.getByRole("menuitem", { name: "Meet" })).toHaveAttribute(
      "href",
      "/meet",
    );
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  test("meet landing masthead shows / MEET and marks Meet in the menu", async ({
    page,
  }) => {
    await page.goto(publicBookingAppUrl("/meet"));
    const masthead = page.locator("header.masthead");
    await expect(masthead).toContainText("MEET");
    await masthead.getByRole("button", { name: /COMPASS/i }).click();
    await expect(page.getByRole("menuitem", { name: "Meet" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("contentinfo")).toContainText("Pricing");
  });

  test("@artifact desktop marketing pages and open menus", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto("/");
    await page
      .getByRole("banner")
      .getByRole("button", { name: /COMPASS/i })
      .click();
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-home-menu-desktop.png",
      fullPage: true,
    });
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-home-desktop.png",
      fullPage: true,
    });

    await page.goto(publicBookingAppUrl("/meet"));
    await page
      .getByRole("banner")
      .getByRole("button", { name: /COMPASS/i })
      .click();
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-meet-menu-desktop.png",
      fullPage: true,
    });
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-meet-desktop.png",
      fullPage: true,
    });

    await page.goto("/products");
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-products-desktop.png",
      fullPage: true,
    });
  });

  test("@artifact mobile marketing pages and open menus", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/");
    await page
      .getByRole("banner")
      .getByRole("button", { name: /COMPASS/i })
      .click();
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-home-menu-mobile.png",
      fullPage: true,
    });
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-home-mobile.png",
      fullPage: true,
    });

    await page.goto(publicBookingAppUrl("/meet"));
    await page
      .getByRole("banner")
      .getByRole("button", { name: /COMPASS/i })
      .click();
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-meet-menu-mobile.png",
      fullPage: true,
    });
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-meet-mobile.png",
      fullPage: true,
    });

    await page.goto("/products");
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-products-mobile.png",
      fullPage: true,
    });
  });

  test("products overview lists both tiles", async ({ page }) => {
    await page.goto("/products");
    await expect(
      page.getByRole("heading", { level: 1, name: "Compass products" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open calendar" }),
    ).toHaveAttribute("href", "/");
    await expect(
      page.getByRole("link", { name: "See meeting pages" }),
    ).toHaveAttribute("href", "/meet");
    await expect(page.getByText(/\$7\.99\/mo/i)).toBeVisible();
  });
});
