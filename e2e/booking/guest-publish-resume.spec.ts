import { expect, test } from "@playwright/test";
import { prepareGuestMeetingSetup } from "./booking-harness";

test("a guest can dismiss and resume Meetings publish without losing the draft or free signup", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 851 });
  const harness = await prepareGuestMeetingSetup(page, {
    standalone: true,
    trial: "awaiting_checkout",
  });
  const main = page.getByRole("main");
  const address = main.getByLabel("Page address");
  const continueButton = main.getByRole("button", {
    name: "Continue",
    exact: true,
  });
  const publish = main.getByRole("button", {
    name: "Publish your meeting page",
  });
  const signup = page.getByRole("dialog", { name: "Nice to meet you" });
  const contextualCopy = signup.getByText(
    "Sign up to publish your meeting page. Your settings are saved.",
  );
  const emailInstead = signup.getByRole("button", {
    name: "Sign up with email instead",
  });
  const genericCalendarSignupCopy = signup.getByText(
    "Compass Calendar is free. No card or trial required.",
  );
  const slug = "resume-guest-qa";

  await address.fill(slug);
  await main.getByRole("button", { name: "Use this address" }).click();
  await expect(
    main.getByRole("heading", { name: "When can people meet with you?" }),
  ).toBeVisible();

  // Before final review resume at the last step, with the address intact.
  await page.reload();
  await page.getByRole("button", { name: "Resume meeting setup" }).click();
  await expect(
    main.getByRole("heading", { name: "When can people meet with you?" }),
  ).toBeVisible();
  await main.getByRole("button", { name: "Back" }).click();
  await expect(address).toHaveValue(slug);
  await main.getByRole("button", { name: "Use this address" }).click();
  await continueButton.click();
  await continueButton.click();
  await expect(publish).toBeVisible();

  // Review survives a refresh even before the user chooses Publish.
  await page.reload();
  await page.getByRole("button", { name: "Resume meeting setup" }).click();
  await expect(publish).toBeVisible();
  await expect(main.getByText(new RegExp(`/meet/${slug}$`))).toBeVisible();
  await publish.click();
  await expect(contextualCopy).toBeVisible();
  await expect(emailInstead).toBeVisible();
  await expect(genericCalendarSignupCopy).toHaveCount(0);
  await expect(signup.getByRole("textbox", { name: "Email" })).toHaveCount(0);

  // Retry in the same mounted wizard without reloading or losing context.
  await emailInstead.click();
  await expect(signup.getByRole("textbox", { name: "Email" })).toBeVisible();
  await signup.getByRole("button", { name: "Back to meeting setup" }).click();
  await expect(signup).toBeHidden();
  await publish.click();
  await expect(contextualCopy).toBeVisible();
  await expect(emailInstead).toBeVisible();

  // Reload while the auth handoff is open; route + saved draft preserve it.
  await page.reload();
  await expect(contextualCopy).toBeVisible();
  await expect(emailInstead).toBeVisible();
  await expect(genericCalendarSignupCopy).toHaveCount(0);

  // Dismiss as in the actual visitor repro, then explicitly resume.
  await signup
    .getByRole("button", { name: "Back to meeting setup" })
    .press("Escape");
  await expect(signup).toBeHidden();
  await page.reload();
  await page.getByRole("button", { name: "Resume meeting setup" }).click();
  await expect(publish).toBeVisible();
  await expect(main.getByText(new RegExp(`/meet/${slug}$`))).toBeVisible();
  await publish.click();
  await expect(contextualCopy).toBeVisible();
  await expect(emailInstead).toBeVisible();
  await expect(genericCalendarSignupCopy).toHaveCount(0);

  // A separate Calendar signup remains a Calendar trial, even with a draft.
  await signup.getByRole("button", { name: "Back to meeting setup" }).click();
  await page.goto("/week?auth=signup");
  await expect(genericCalendarSignupCopy).toBeVisible();
  await expect(contextualCopy).toHaveCount(0);
  await expect(signup.getByRole("textbox", { name: "Email" })).toBeVisible();
  expect(harness.putBodies).toEqual([]);
  expect(harness.billingActions).toEqual([]);
});
