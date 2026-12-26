import { expect, test } from "@playwright/test";

test("consultant paid-booking offer and fee calculator fit a phone", async ({
  page,
  baseURL,
}) => {
  // Local CI only. No signup, billing, or analytics request is sent.
  if (!baseURL) throw new Error("Expected the configured CI base URL.");
  const origin = new URL(baseURL).origin;
  await page.route("**/*", (route) => {
    const request = route.request();
    if (
      request.method() !== "GET" ||
      new URL(request.url()).origin !== origin
    ) {
      return route.abort();
    }
    return route.continue();
  });
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(
    "/for/consultants?utm_source=qa&gclid=a%26b&from=bad&auth=bad&meetingSetup=0&token=ignore",
  );
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Turn client interest into booked calls.",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Try paid bookings free for 30 days.", { exact: true }),
  ).toBeVisible();

  await expect(
    page.getByText("One award per account per rolling 12 months.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "How it works" }),
  ).toHaveAttribute(
    "href",
    "/meet?utm_source=qa&gclid=a%26b#booking-link-guarantee",
  );

  await expect(
    page.getByText("Your booking link goes down? Get a year free."),
  ).toBeVisible();
  await expect(
    page.getByText("at least one continuous minute because of Compass", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Illustrative Stripe Checkout/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", {
      name: /Illustrative confirmation after payment succeeds/,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Illustrative example, not a live booking or payment.", {
      exact: false,
    }),
  ).toBeVisible();

  const ctas = page.getByRole("link", { name: "Create your booking link" });
  await expect(ctas).toHaveCount(2);
  const expected =
    "/meetings?meetingSetup=1&from=consultants_paid_setup&utm_source=qa&gclid=a%26b";
  await expect(ctas.first()).toBeVisible();
  await expect(ctas.first()).toHaveAttribute("href", expected);
  await expect(ctas.last()).toHaveAttribute("href", expected);

  await page.getByRole("spinbutton", { name: "Price per session" }).fill("300");
  await expect(
    page.getByRole("cell", { name: "$79.99", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
