import { expect, test } from "@playwright/test";
import { prepareSignedInBookingSettingsPage } from "./booking-harness";

const paid = {
  id: "default",
  label: "Consultation",
  durationMinutes: 45,
  paymentPrice: { amountMinor: 7500, currency: "usd" },
  cancellationPolicy: "Refund until 24 hours before the meeting.",
};
const otherPaid = {
  id: "coaching",
  label: "Coaching",
  durationMinutes: 60,
  paymentPrice: { amountMinor: 15000, currency: "usd" },
};
const free = { id: "intro", label: "Intro", durationMinutes: 15 };
const meetingTypes = [paid, otherPaid, free];

test("a downgraded host can intentionally make only one existing paid type free", async ({
  page,
}) => {
  const harness = await prepareSignedInBookingSettingsPage(page, {
    standalone: true,
    billing: "expired",
    payments: "ready",
    meetingTypes,
  });
  const main = page.getByRole("main");
  await expect(
    main.getByRole("button", { name: "Get Compass Pro" }),
  ).toBeVisible();
  await expect(main.getByLabel("Consultation price (USD)")).toHaveCount(0);
  await expect(
    main.getByRole("button", { name: "Make Consultation free" }),
  ).toBeVisible({ timeout: 5000 });
  await main.getByRole("button", { name: "Make Consultation free" }).click();
  await expect(
    main.getByRole("button", { name: "Make Consultation free" }),
  ).toHaveCount(0);
  await expect(
    main.getByRole("button", { name: "Make Coaching free" }),
  ).toBeVisible();
  expect(harness.putBodies).toEqual([]);
  await main.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => harness.putBodies.length).toBe(1);
  expect(harness.putBodies[0]?.meetingTypes).toEqual([
    { id: "default", label: "Consultation", durationMinutes: 45 },
    otherPaid,
    free,
  ]);
  expect(harness.paymentActions).toEqual([]);
});

test("a Pro host with payments paused can recover a previously paid link", async ({
  page,
}) => {
  const harness = await prepareSignedInBookingSettingsPage(page, {
    standalone: true,
    billing: "pro",
    payments: "unavailable",
    meetingTypes: [paid],
  });
  const main = page.getByRole("main");
  await expect(
    main.getByRole("button", { name: "Make Consultation free" }),
  ).toBeVisible({ timeout: 5000 });
  await main.getByRole("button", { name: "Make Consultation free" }).click();
  expect(harness.putBodies).toEqual([]);
  await main.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => harness.putBodies.length).toBe(1);
  expect(harness.putBodies[0]?.meetingTypes).toEqual([
    { id: "default", label: "Consultation", durationMinutes: 45 },
  ]);
  expect(harness.paymentActions).toEqual([]);
});
