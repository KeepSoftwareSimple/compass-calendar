import { expect, test } from "@playwright/test";
import { prepareGuestMeetingSetup } from "./booking-harness";

test("taken address is rejected before signup or advancing the mobile wizard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const harness = await prepareGuestMeetingSetup(page, {
    standalone: true,
    fromConsultants: true,
    addressAvailability: (slug) => slug !== "consultation-taken",
  });
  const main = page.getByRole("main");
  const address = main.getByLabel("Page address");
  const useAddress = main.getByRole("button", { name: "Use this address" });
  await address.fill("Consultation-Taken");
  await expect(address).toHaveValue("consultation-taken");
  await useAddress.click();
  await expect(
    main.getByText("That address is already taken. Try another."),
  ).toBeVisible({ timeout: 5000 });
  await expect(address).toBeFocused();
  await expect(address).toHaveAttribute("aria-invalid", "true");
  await expect(main.getByText("Step 1 of 4", { exact: true })).toBeVisible();
  await address.fill("consultation-new");
  await useAddress.click();
  await expect(
    main.getByRole("heading", { name: "When can people meet with you?" }),
  ).toBeVisible();
  expect(harness.addressChecks).toEqual([
    "consultation-taken",
    "consultation-new",
  ]);
  expect(harness.putBodies).toEqual([]);
  expect(harness.billingActions).toEqual([]);
});

test("editing while an address check is pending discards the stale taken result", async ({
  page,
}) => {
  let finishOld!: (available: boolean) => void;
  const oldResult = new Promise<boolean>((resolve) => {
    finishOld = resolve;
  });
  const harness = await prepareGuestMeetingSetup(page, {
    standalone: true,
    addressAvailability: (slug) =>
      slug === "old-candidate" ? oldResult : true,
  });
  const main = page.getByRole("main");
  const address = main.getByLabel("Page address");
  try {
    await address.fill("old-candidate");
    await main.getByRole("button", { name: "Use this address" }).click();
    await expect(
      main.getByRole("button", { name: "Checking address…" }),
    ).toBeDisabled();
    await expect.poll(() => harness.addressChecks).toEqual(["old-candidate"]);
    await address.fill("new-candidate");
    await expect(address).toBeFocused();
    await main.getByRole("button", { name: "Use this address" }).click();
    await expect(
      main.getByRole("heading", { name: "When can people meet with you?" }),
    ).toBeVisible();
    finishOld(false);
    await expect(
      main.getByText("That address is already taken. Try another."),
    ).toHaveCount(0);
    await expect(main.getByText("Step 2 of 4", { exact: true })).toBeVisible();
    expect(harness.addressChecks).toEqual(["old-candidate", "new-candidate"]);
    expect(harness.putBodies).toEqual([]);
  } finally {
    finishOld(false);
  }
});

test("temporary check failure allows explicit continuation and keeps the draft", async ({
  page,
}) => {
  const harness = await prepareGuestMeetingSetup(page, {
    standalone: true,
    addressAvailability: () => undefined,
  });
  const main = page.getByRole("main");
  const address = main.getByLabel("Page address");
  await address.fill("a");
  await main.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    main.getByText("Use 3 to 32 lowercase letters, digits, or hyphens"),
  ).toBeVisible();
  expect(harness.addressChecks).toEqual([]);
  await address.fill("recoverable-draft");
  await main.getByRole("button", { name: "Use this address" }).click();
  const warning = main.getByText(/We couldn't check this address right now/);
  await expect(warning).toBeVisible();
  await expect(address).toHaveValue("recoverable-draft");
  await expect(address).not.toHaveAttribute("aria-invalid", "true");
  await page.reload();
  await page.getByRole("button", { name: "Resume meeting setup" }).click();
  await expect(address).toHaveValue("recoverable-draft");
  await main.getByRole("button", { name: "Use this address" }).click();
  await expect(warning).toBeVisible();
  await main.getByRole("button", { name: "Continue anyway" }).click();
  await expect(
    main.getByRole("heading", { name: "When can people meet with you?" }),
  ).toBeVisible();
  expect(harness.addressChecks).toEqual([
    "recoverable-draft",
    "recoverable-draft",
  ]);
  expect(harness.putBodies).toEqual([]);
  expect(harness.billingActions).toEqual([]);
});

test("a stalled address check times out instead of dead-ending setup", async ({
  page,
}) => {
  let finish!: (available: boolean) => void;
  const pending = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const harness = await prepareGuestMeetingSetup(page, {
    standalone: true,
    addressAvailability: () => pending,
  });
  const main = page.getByRole("main");
  try {
    await main.getByLabel("Page address").fill("slow-check");
    await main.getByRole("button", { name: "Use this address" }).click();
    await expect(
      main.getByRole("button", { name: "Checking address…" }),
    ).toBeDisabled();
    await expect(
      main.getByText(/We couldn't check this address right now/),
    ).toBeVisible({ timeout: 6000 });
    await main.getByRole("button", { name: "Continue anyway" }).click();
    await expect(
      main.getByRole("heading", { name: "When can people meet with you?" }),
    ).toBeVisible();
    expect(harness.addressChecks).toEqual(["slow-check"]);
    expect(harness.putBodies).toEqual([]);
    expect(harness.billingActions).toEqual([]);
  } finally {
    finish(false);
  }
});
