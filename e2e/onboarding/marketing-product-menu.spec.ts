import { expect, type Page, test } from "@playwright/test";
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

  test.describe("desktop masthead path spacing", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    const desktopPages = [
      {
        slug: "home",
        goto: async (page: Page) => page.goto("/"),
        pattern: /COMPASS\s+\/\s+LANDING PAGE/,
      },
      {
        slug: "meet",
        goto: async (page: Page) => page.goto(publicBookingAppUrl("/meet")),
        pattern: /COMPASS\s+\/\s+MEET/,
      },
      {
        slug: "products",
        goto: async (page: Page) => page.goto("/products"),
        pattern: /COMPASS\s+\/\s+PRODUCTS/,
      },
      {
        slug: "bujo",
        goto: async (page: Page) => page.goto("/for/bujo"),
        pattern: /COMPASS\s+\/\s+FOR\s+\/\s+BUJO/,
      },
    ] as const;

    for (const { slug, goto, pattern } of desktopPages) {
      test(`spaced path segments on ${slug}`, async ({ page }) => {
        await goto(page);
        const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
        await expect(breadcrumb).toBeVisible();
        const pathText = (await breadcrumb.innerText()).replace(/\s+/g, " ");
        expect(pathText).toMatch(pattern);
      });
    }
  });

  test.describe("mobile masthead path", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    const mobilePages = [
      {
        slug: "home",
        goto: async (page: Page) => page.goto("/"),
        suffix: "CALENDAR",
      },
      {
        slug: "meet",
        goto: async (page: Page) => page.goto(publicBookingAppUrl("/meet")),
        suffix: "MEET",
      },
      {
        slug: "products",
        goto: async (page: Page) => page.goto("/products"),
        suffix: "PRODUCTS",
      },
      {
        slug: "for",
        goto: async (page: Page) => page.goto("/for"),
        suffix: "FOR",
      },
      {
        slug: "bujo",
        goto: async (page: Page) => page.goto("/for/bujo"),
        suffix: "BUJO",
      },
    ] as const;

    for (const { slug, goto, suffix } of mobilePages) {
      test(`no dangling slash in masthead path on ${slug}`, async ({
        page,
      }) => {
        await goto(page);
        const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
        await expect(breadcrumb).toBeVisible();
        const pathText = (await breadcrumb.innerText())
          .replace(/\s+/g, " ")
          .trim();
        expect(pathText).not.toMatch(/\/\s*$/);
        expect(pathText).toMatch(new RegExp(`COMPASS\\s+${suffix}`, "i"));
      });
    }
  });

  test("@artifact meet landing desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(publicBookingAppUrl("/meet"));
    const setupCta = page.getByRole("link", {
      name: "Set up your meeting page",
    });
    await expect(setupCta).toBeVisible();
    await expect(setupCta).toHaveCSS("color", "rgb(246, 243, 234)");

    const footer = page.getByRole("contentinfo");
    const example = page.getByRole("heading", { name: /Meet with Alex Chen/i });
    const footerBox = await footer.boundingBox();
    const exampleBox = await example.boundingBox();
    expect(footerBox && exampleBox).toBeTruthy();
    if (footerBox && exampleBox) {
      expect(footerBox.y).toBeGreaterThan(
        exampleBox.y + exampleBox.height - 20,
      );
    }

    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-meet-desktop.png",
      fullPage: true,
    });
    await page
      .locator("header.masthead")
      .getByRole("button", { name: /COMPASS/i })
      .click();
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-meet-menu-desktop.png",
      fullPage: true,
    });
  });

  test("@artifact meet landing mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(publicBookingAppUrl("/meet"));

    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-meet-mobile.png",
      fullPage: true,
    });
    await page
      .locator("header.masthead")
      .getByRole("button", { name: /COMPASS/i })
      .click();
    await page.screenshot({
      path: "/opt/cursor/artifacts/marketing-meet-menu-mobile.png",
      fullPage: true,
    });
  });

  test("@artifact marketing masthead headers", async ({ page }) => {
    const headerPages = [
      {
        slug: "home",
        viewport: { width: 1440, height: 900 } as const,
        goto: async (p: Page) => p.goto("/"),
      },
      {
        slug: "meet",
        viewport: { width: 1440, height: 900 } as const,
        goto: async (p: Page) => p.goto(publicBookingAppUrl("/meet")),
      },
      {
        slug: "products",
        viewport: { width: 1440, height: 900 } as const,
        goto: async (p: Page) => p.goto("/products"),
      },
      {
        slug: "for",
        viewport: { width: 1440, height: 900 } as const,
        goto: async (p: Page) => p.goto("/for"),
      },
      {
        slug: "bujo",
        viewport: { width: 1440, height: 900 } as const,
        goto: async (p: Page) => p.goto("/for/bujo"),
      },
      {
        slug: "home-mobile",
        viewport: { width: 390, height: 844 } as const,
        goto: async (p: Page) => p.goto("/"),
      },
      {
        slug: "meet-mobile",
        viewport: { width: 390, height: 844 } as const,
        goto: async (p: Page) => p.goto(publicBookingAppUrl("/meet")),
      },
      {
        slug: "products-mobile",
        viewport: { width: 390, height: 844 } as const,
        goto: async (p: Page) => p.goto("/products"),
      },
      {
        slug: "for-mobile",
        viewport: { width: 390, height: 844 } as const,
        goto: async (p: Page) => p.goto("/for"),
      },
      {
        slug: "bujo-mobile",
        viewport: { width: 390, height: 844 } as const,
        goto: async (p: Page) => p.goto("/for/bujo"),
      },
    ] as const;

    for (const { slug, viewport, goto } of headerPages) {
      await page.setViewportSize(viewport);
      await goto(page);
      await page.locator("header.masthead").screenshot({
        path: `/opt/cursor/artifacts/marketing-header-${slug}.png`,
      });
    }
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
