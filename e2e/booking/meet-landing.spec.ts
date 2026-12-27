import { expect, test } from "@playwright/test";
import { SUPPORT_EMAIL } from "@core/constants/core.constants";
import { expectNoAxeViolations } from "../utils/axe-assertion";
import { publicBookingAppUrl } from "./booking-harness";

const HEADING = "More client meetings. Fewer emails.";
const DOCUMENT_TITLE = "Compass Meetings: Free Calendly alternative - Compass";

test.describe("meeting landing page", () => {
  test("bare /meet renders the landing page with one page shell", async ({
    page,
  }) => {
    await page.goto(publicBookingAppUrl("/meet"), {
      waitUntil: "domcontentloaded",
    });

    await expect(
      page.getByRole("heading", { level: 1, name: HEADING }),
    ).toBeVisible();
    await expect(page).toHaveTitle(DOCUMENT_TITLE);
    await expect(
      page.getByRole("link", { name: "Get a free booking link" }).first(),
    ).toHaveAttribute("href", "/meetings?meetingSetup=1");
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: "Make your own free booking page" }),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "Set up your link before signing up. No card or trial.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Try paid bookings free for 30 days" }),
    ).toHaveAttribute("href", "#pricing");
    await expect(
      page.getByRole("heading", { name: "Try paid bookings free for 30 days" }),
    ).toBeVisible();
    await expect(
      page
        .getByText("One award per account per rolling 12 months.", {
          exact: false,
        })
        .first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Get a free booking link" }).last(),
    ).toHaveAttribute("href", "/meetings?meetingSetup=1");
    await expect(page.getByText(/Already use Compass/i)).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test("comparison and signup fit a phone without horizontal page overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(publicBookingAppUrl("/meet"));
    await expect(page.getByRole("table")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Try paid bookings free for 30 days" }),
    ).toHaveAttribute("href", "#pricing");
    await expect(
      page.getByRole("heading", { name: "Try paid bookings free for 30 days" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Get a free booking link" }).last(),
    ).toHaveAttribute("href", "/meetings?meetingSetup=1");
    await expect(
      page.getByRole("link", { name: "Get a free booking link" }).first(),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  });

  test("the guarantee details remain accessible to signed-in hosts", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "compass.auth",
        JSON.stringify({ hasAuthenticated: true }),
      );
    });
    await page.goto(publicBookingAppUrl("/meet#booking-link-guarantee"));
    await expect(page).toHaveURL(/\/meet#booking-link-guarantee$/);
    const terms = page.getByRole("region", { name: "Booking link guarantee" });
    await expect(terms.getByText("Who qualifies")).toBeVisible();
    await expect(
      terms
        .getByText("at least one continuous minute because of Compass", {
          exact: false,
        })
        .first(),
    ).toBeVisible();
    await expect(
      terms.getByText("Report the problem within 30 days", { exact: false }),
    ).toBeVisible();
    await expect(terms.getByRole("link")).toHaveAttribute(
      "href",
      `mailto:${SUPPORT_EMAIL}`,
    );
    await expect(terms).toBeFocused();
  });

  for (const width of [390, 1280]) {
    test(`guarantee terms and setup link are reachable at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(publicBookingAppUrl("/meet"));
      await expect(
        page.getByRole("link", { name: "Get a free booking link" }).first(),
      ).toBeVisible();
      const details = page.getByRole("link", {
        name: "How it works",
        exact: true,
      });
      await details.focus();
      await details.press("Enter");
      await expect(page).toHaveURL(/#booking-link-guarantee$/);
      const terms = page.getByRole("region", {
        name: "Booking link guarantee",
      });
      await expect(terms).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(terms.getByRole("link")).toBeFocused();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    });
  }

  for (const { width, signedIn } of [
    { width: 390, signedIn: false },
    { width: 1280, signedIn: true },
  ]) {
    test(`direct guest demo works at ${width}px (signed in: ${signedIn})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      if (signedIn) {
        await page.addInitScript(() => {
          localStorage.setItem(
            "compass.auth",
            JSON.stringify({ hasAuthenticated: true }),
          );
        });
      }
      await page.goto(publicBookingAppUrl("/meet#booking-example"));
      await expect(page).toHaveURL(/\/meet#booking-example$/);
      const section = page.getByRole("region", {
        name: "See what your clients see",
      });
      await expect(section).toBeFocused();
      await expect(
        section.getByRole("heading", {
          level: 2,
          name: "See what your clients see",
        }),
      ).toBeInViewport();
      await expect(
        section.getByText("No meeting is created and no email is sent.", {
          exact: false,
        }),
      ).toBeVisible();
      const example = section.getByRole("region", {
        name: "What your guests see",
      });
      await example.getByRole("button", { name: "10:00 AM" }).click();
      await expect(
        example.getByRole("heading", { name: "Your details" }),
      ).toBeFocused();
      await example
        .getByRole("button", { name: "Confirm example booking" })
        .click();
      await expect(
        example.getByRole("heading", { name: "You’re meeting with Alex Chen" }),
      ).toBeFocused();
      await expect(
        section.getByRole("link", { name: "Get a free booking link" }),
      ).toHaveAttribute("href", "/meetings?meetingSetup=1");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    });
  }

  test("/meet/ with a trailing slash renders the same page", async ({
    page,
  }) => {
    await page.goto(publicBookingAppUrl("/meet/"), {
      waitUntil: "domcontentloaded",
    });

    await expect(
      page.getByRole("heading", { level: 1, name: HEADING }),
    ).toBeVisible();
  });

  test("visitors can try a booking and return to the example times", async ({
    page,
  }) => {
    await page.goto(publicBookingAppUrl("/meet"));
    await page.getByRole("link", { name: "Try a guest demo" }).click();
    await expect(page).toHaveURL(/#booking-example$/);
    const example = page.getByRole("region", { name: "What your guests see" });
    const time = example.getByRole("button", { name: "10:00 AM" });

    await time.press("Enter");
    await expect(
      example.getByRole("heading", { name: "Your details" }),
    ).toBeFocused();
    await expect(example.getByRole("textbox", { name: "Email" })).toHaveValue(
      "sam@example.com",
    );
    await example
      .getByRole("button", { name: "Confirm example booking" })
      .click();
    await expect(
      example.getByRole("heading", { name: "You’re meeting with Alex Chen" }),
    ).toBeFocused();
    await example
      .getByRole("button", { name: "Back to available times" })
      .click();
    await expect(
      example.getByRole("heading", { name: "Pick a time" }),
    ).toBeFocused();
    await expect(time).toHaveAttribute("aria-pressed", "true");
  });

  test("an unknown /meet path shows one not-found shell that links to the landing page", async ({
    page,
  }) => {
    await page.goto(publicBookingAppUrl("/meet/nope/extra/segments"), {
      waitUntil: "domcontentloaded",
    });

    await expect(
      page.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: "Make your own free booking page" }),
    ).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: "See how meeting pages work" }),
    ).toHaveAttribute("href", "/meet");
  });
});
