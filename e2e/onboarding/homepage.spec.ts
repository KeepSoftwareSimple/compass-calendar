import { expect, test } from "@playwright/test";

test.use({
  storageState: { cookies: [], origins: [] },
  reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
    route.abort(),
  );
});

test("the terminal supports keyboard choices, a demo event, and guest entry", async ({
  page,
}) => {
  await page.goto("/start?utm_campaign=launch-test");
  await expect(page).toHaveURL(/\/\?utm_campaign=launch-test$/);
  await expect(
    page.getByRole("heading", { name: "COMPASS CALENDAR" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Source on GitHub" }),
  ).toHaveAttribute(
    "href",
    "https://github.com/KeepSoftwareSimple/compass-calendar",
  );

  const intro = page.getByRole("button", { name: /^1\. I am new/ });
  await expect(intro).toBeVisible();
  await page.keyboard.press("1");
  const tour = page.getByRole("button", { name: /^1\. Show me/ });
  await tour.focus();
  await page.keyboard.press("j");
  await expect(
    page.getByRole("button", { name: /^2\. Try the calendar/ }),
  ).toBeFocused();
  await page.keyboard.press("k");
  await expect(tour).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("button", { name: /Create a demo event/ }),
  ).toBeVisible();
  await page.keyboard.press("c");
  await expect(
    page.getByRole("paragraph").filter({ hasText: /10:00 AM.*New event/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /That is enough/ }).click();

  await expect(page).toHaveURL(/\/week\?.*utm_campaign=launch-test/);
  await expect(
    page.getByRole("complementary", { name: "Create your first event" }),
  ).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.getByText("It's on the calendar.")).toBeVisible();
});

test("the terminal can send a desktop reminder without subscribing the visitor", async ({
  page,
}) => {
  await page.route("**/api/landing/desktop-reminder", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      email: "visitor@example.com",
      updates: false,
    });
    await route.fulfill({ json: { ok: true, updatesSubscribed: false } });
  });

  await page.goto("/?mobile=1");
  await page.getByRole("button", { name: /Try the calendar now/ }).click();
  await page.getByRole("button", { name: /Email me the link/ }).click();
  await expect(
    page.getByRole("checkbox", { name: /Compass updates/ }),
  ).not.toBeChecked();
  await page
    .getByRole("textbox", { name: "Your email" })
    .fill("visitor@example.com");
  await page.getByRole("button", { name: "Send me the link" }).click();
  await expect(
    page.getByRole("paragraph").filter({ hasText: /Check your inbox/ }),
  ).toBeVisible();
});

test("the homepage remains actionable without the story engine", async ({
  page,
}) => {
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "COMPASS CALENDAR" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create an account" }),
  ).toHaveAttribute("href", /auth=signup/);
  await expect(
    page.getByRole("link", { name: "Open calendar" }),
  ).toHaveAttribute("href", /\/week\?/);
});
