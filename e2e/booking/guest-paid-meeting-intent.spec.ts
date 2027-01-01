import { devices, expect, test } from "@playwright/test";
import { prepareGuestMeetingSetup } from "./booking-harness";

test.use({
  viewport: { width: 390, height: 844 },
  userAgent: devices["Pixel 7"].userAgent,
  isMobile: true,
  hasTouch: true,
});

const paidNextSteps =
  /connect Stripe and start your 30-day paid-booking trial if eligible/;

test("paid consultant setup keeps its purpose through review, signup and resume without changing free setup", async ({
  page,
}) => {
  const harness = await prepareGuestMeetingSetup(page, { standalone: true });
  // The harness installs guest API fixtures, then opens a default wizard. Start
  // this journey with no saved draft, as a visitor coming from the landing page.
  await page.evaluate(() => {
    localStorage.removeItem("compass.booking.guest-meeting-setup-draft");
    localStorage.removeItem(
      "compass.booking.guest-meeting-setup-ready-to-publish",
    );
  });
  await page.goto(
    "/for/consultants?utm_source=chatgpt&utm_medium=paid&utm_campaign=consultants_meetings&oppref=ref%2B%2F%3D",
  );
  await page
    .getByRole("checkbox", { name: /Allow Compass to tell OpenAI/ })
    .check();
  await page
    .getByRole("link", { name: "Create your booking link" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/meetings(?:[?#]|$)/);
  const landing = new URL(page.url());
  expect(landing.searchParams.get("utm_source")).toBe("chatgpt");
  expect(landing.searchParams.get("utm_medium")).toBe("paid");
  expect(landing.searchParams.get("utm_campaign")).toBe("consultants_meetings");
  expect(landing.searchParams.has("oppref")).toBe(false);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("compass.analytics.ad-click") ?? "{}")
          .id,
    ),
  ).toBe("ref+/=");
  const main = page.getByRole("main");
  await main.getByLabel("Page address").fill("consultant-qa");
  await main.getByRole("button", { name: "Use this address" }).click();
  await main.getByRole("button", { name: "Continue", exact: true }).click();
  await main.getByRole("button", { name: "Continue", exact: true }).click();
  const publish = main.getByRole("button", {
    name: "Publish your meeting page",
  });
  await expect(publish).toBeVisible();
  await expect(main.getByText(paidNextSteps)).toBeInViewport();
  await expect(
    main.getByText("One free booking link. No card required."),
  ).toBeVisible();
  await publish.click();
  const signup = page.getByRole("dialog", { name: "Nice to meet you" });
  await expect(signup.getByText(paidNextSteps)).toBeInViewport();
  await signup.getByRole("button", { name: "Back to meeting setup" }).click();
  await expect(publish).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Resume meeting setup" }).click();
  await expect(publish).toBeVisible();
  await expect(main.getByText(paidNextSteps)).toBeVisible();
  await publish.click();
  await expect(signup.getByText(paidNextSteps)).toBeVisible();
  await signup.getByRole("button", { name: "Back to meeting setup" }).click();

  // An explicit free CTA in the same browser must not inherit paid intent.
  await page.goto("/meetings?meetingSetup=1&from=homepage_plan");
  await expect(publish).toBeVisible();
  await expect(main.getByText(paidNextSteps)).toHaveCount(0);
  await expect(
    main.getByText("One free booking link. No card required."),
  ).toBeVisible();
  await publish.click();
  await expect(
    signup.getByText(
      "Sign up to publish your meeting page. Your settings are saved.",
    ),
  ).toBeVisible();
  await expect(signup.getByText(paidNextSteps)).toHaveCount(0);
  expect(harness.putBodies).toEqual([]);
  expect(harness.billingActions).toEqual([]);
});
