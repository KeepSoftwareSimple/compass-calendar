import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("the homepage makes the demo and the guest calendar available by keyboard", async ({
  page,
}) => {
  await page.goto("/start?utm_campaign=launch-test");
  await expect(page).toHaveURL(/\/\?utm_campaign=launch-test$/);
  await expect(
    page.getByRole("heading", { name: "The keyboard calendar" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create an account" }),
  ).toHaveAttribute("href", /\/week\?auth=signup/);
  await expect(
    page.getByRole("link", { name: "Source on GitHub" }),
  ).toHaveAttribute(
    "href",
    "https://github.com/KeepSoftwareSimple/compass-calendar",
  );

  const demo = page.getByText("See it in action", { exact: true });
  await demo.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("c");
  await expect(
    page.getByRole("status").filter({ hasText: "New event" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Try the calendar" }).click();

  await expect(page).toHaveURL(/\/week\?/);
  await expect(
    page.getByRole("complementary", { name: "Create your first event" }),
  ).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.getByText("It's on the calendar.")).toBeVisible();
});

test("a phone visitor can try the demo and request only a desktop reminder", async ({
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
  await expect(
    page.getByRole("link", { name: "Try the calendar" }),
  ).toBeHidden();
  await page.getByText("See it in action", { exact: true }).click();
  await page.getByRole("button", { name: "C, create a demo event" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "New event" }),
  ).toBeVisible();

  await page.getByText("Email me the desktop link", { exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: /Compass updates/ }),
  ).not.toBeChecked();
  await page
    .getByRole("textbox", { name: "Your email" })
    .fill("visitor@example.com");
  await page.getByRole("button", { name: "Send me the link" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Check your inbox" }),
  ).toBeVisible();
});

test("the homepage remains actionable without the tour engine", async ({
  page,
}) => {
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());
  await page.goto("/?returning=1");

  await expect(
    page.getByRole("heading", { name: "The keyboard calendar" }),
  ).toBeVisible();
  await expect(
    page.getByText("Take the one-minute tour", { exact: true }),
  ).toBeHidden();
  await expect(
    page.getByRole("link", { name: "My calendar", exact: true }),
  ).toHaveAttribute("href", /\/week\?/);
});
