import { expect, test } from "@playwright/test";
import {
  dismissOnboardingBeforeBoot,
  getSavedEventsByTitle,
  pressModEnterOnFocusedElement,
} from "../utils/event-test-utils";

test.describe("Month calendar", () => {
  test.beforeEach(async ({ page }) => {
    await dismissOnboardingBeforeBoot(page, {
      calendarTimeZone: "America/Denver",
    });
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("keeps a single cursor, creates on the selected day and remembers it after reload", async ({
    page,
  }) => {
    await page.goto("/month/2027-01-28", { waitUntil: "domcontentloaded" });
    const january = page.getByRole("grid", { name: "January 2027 calendar" });
    const january28 = january.getByRole("gridcell", {
      name: /January 28, 2027/,
    });
    await expect(january28).toBeFocused();
    await expect(january.locator('[tabindex="0"]')).toHaveCount(1);

    await page.keyboard.press("ArrowDown");
    const february = page.getByRole("grid", { name: "February 2027 calendar" });
    const february4 = february.getByRole("gridcell", {
      name: /February 4, 2027/,
    });
    await expect(february4).toBeFocused();
    await expect(page).toHaveURL(/\/month\/2027-02-04$/);

    await page.keyboard.type("1130");
    const details = page.getByRole("region", { name: "Event details" });
    await expect(details).toBeVisible();
    const title = "Month keyboard review";
    await details.getByRole("textbox").first().fill(title);
    await pressModEnterOnFocusedElement(page);
    await expect(details).toBeHidden();
    await expect
      .poll(async () => (await getSavedEventsByTitle(page, title)).length)
      .toBe(1);
    const saved = await getSavedEventsByTitle(page, title);
    expect(Date.parse(saved[0].startDate)).toBe(
      Date.parse("2027-02-04T11:30:00-07:00"),
    );

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(february4).toHaveAttribute("aria-selected", "true");
    await february4.focus();
    await page.keyboard.press("Enter");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    const item = agenda.getByRole("button", { name: new RegExp(title) });
    await expect(item).toBeFocused();
    await page.keyboard.press("Alt+Shift+ArrowRight");
    await expect(page).toHaveURL(/\/month\/2027-02-11$/);
    await expect(item).toBeFocused();
    await expect
      .poll(async () =>
        Date.parse((await getSavedEventsByTitle(page, title))[0].startDate),
      )
      .toBe(Date.parse("2027-02-11T11:30:00-07:00"));
  });

  test("opens a day by two-digit jump, returns to the same cursor, and does not create a draft", async ({
    page,
  }) => {
    await page.goto("/month/2027-02-01", { waitUntil: "domcontentloaded" });
    const selected = page.getByRole("gridcell", { name: /February 1, 2027/ });
    await expect(selected).toBeFocused();
    await page.keyboard.press("f");
    await page.keyboard.type("31");
    await expect(page).toHaveURL(/\/month\/2027-02-01$/);
    await expect(
      page.getByRole("region", { name: "Event details" }),
    ).toHaveCount(0);
    await page.keyboard.press("f");
    await page.keyboard.type("17");
    const agenda = page.getByRole("region", { name: "Day agenda" });
    await expect(agenda.getByRole("heading")).toHaveText(
      "Wednesday, February 17",
    );
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(agenda).toBeHidden();
    await expect(
      page.getByRole("gridcell", { name: /February 17, 2027/ }),
    ).toBeFocused();
  });
});
