import { expect, type Page, test } from "@playwright/test";
import { type BookingMeetingType } from "@core/types/booking.contracts";
import {
  buildBookableSlot,
  formatSlotButtonLabel,
  preparePublicBookingPage,
} from "./booking-harness";

const MEETING_TYPES = [
  { id: "default", label: "Intro call", durationMinutes: 30 },
  { id: "type-deep", label: "Deep dive", durationMinutes: 60 },
  { id: "type-quick", label: "Check-in", durationMinutes: 15 },
];

const typeButton = (page: Page, label: string) =>
  page.getByRole("button", { name: new RegExp(`^${label}`) });

/**
 * Samples the top of "Pick a time" and the picker on every animation frame,
 * so a shift that lasts one frame still shows up.
 */
const trackPickerTops = (page: Page) =>
  page.evaluate(() => {
    const w = window as Window & { __pickerTops?: Record<string, number[]> };
    const tops: Record<string, number[]> = { heading: [], picker: [] };
    w.__pickerTops = tops;
    const record = (key: string, el: Element | null | undefined) => {
      if (!el) return;
      const top = Math.round(el.getBoundingClientRect().top);
      const seen = tops[key]!;
      if (seen.at(-1) !== top) seen.push(top);
    };
    const tick = () => {
      record(
        "heading",
        Array.from(document.querySelectorAll("h2")).find(
          (el) => el.textContent?.trim() === "Pick a time",
        ),
      );
      record("picker", document.querySelector("[data-meeting-type]"));
      requestAnimationFrame(tick);
    };
    tick();
  });

const readPickerTops = (page: Page) =>
  page.evaluate(
    () =>
      (window as Window & { __pickerTops?: Record<string, number[]> })
        .__pickerTops ?? {},
  );

test.describe("public booking meeting types", () => {
  test("a page with one type shows no type picker", async ({ page }) => {
    await preparePublicBookingPage(page);
    await expect(page.getByText("Pick a meeting")).toHaveCount(0);
    await expect(page.locator("[data-meeting-type]")).toHaveCount(0);
  });

  test("discloses and preserves meeting identity and price on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const slot = buildBookableSlot(60);
    const paidType = {
      ...MEETING_TYPES[1]!,
      durationMinutes: 60,
      paymentPrice: { amountMinor: 7500, currency: "usd" },
    } satisfies BookingMeetingType;
    const captured = await preparePublicBookingPage(page, {
      meetingTypes: [MEETING_TYPES[0]!, paidType],
      search: "?type=type-deep",
      slots: [slot],
    });
    await expect(typeButton(page, "Intro call")).toContainText("Free");
    await expect(typeButton(page, "Deep dive")).toContainText("$75.00");
    await expect(page.getByText("Price: $75.00")).toBeVisible();
    const pay = page.getByRole("button", { name: "Pay $75.00 with Stripe" });
    await expect(pay).toHaveCount(0);
    await page
      .getByRole("button", { name: formatSlotButtonLabel(slot.slotStart) })
      .click();
    await expect(pay).toBeVisible();
    await expect(page.getByText("Deep dive", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "Change meeting or time" }).click();
    await expect(typeButton(page, "Deep dive")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await typeButton(page, "Intro call").click();
    await expect(pay).toHaveCount(0);
    await page
      .getByRole("button", { name: formatSlotButtonLabel(slot.slotStart) })
      .click();
    await expect(page.getByText("Intro call", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Confirm meeting" }),
    ).toBeVisible();
    await expect(page.getByText("Deep dive", { exact: true })).toHaveCount(0);
    expect(captured.reservationPosts).toHaveLength(0);
  });

  test("1, 2 and 3 switch types without moving the picker", async ({
    page,
  }) => {
    const captured = await preparePublicBookingPage(page, {
      meetingTypes: MEETING_TYPES,
    });
    await expect(typeButton(page, "Intro call")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await trackPickerTops(page);

    await page.keyboard.press("2");
    await expect(typeButton(page, "Deep dive")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page).toHaveURL(/[?&]type=type-deep/);
    await expect(
      page.getByText("1 hour", { exact: false }).first(),
    ).toBeVisible();
    await expect
      .poll(() =>
        captured.slotQueries.some((q) => q.meetingTypeId === "type-deep"),
      )
      .toBe(true);

    await page.keyboard.press("3");
    await expect(typeButton(page, "Check-in")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.keyboard.press("1");
    await expect(typeButton(page, "Intro call")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // Type #1 is the plain page link.
    await expect(page).not.toHaveURL(/[?&]type=/);
    await expect(
      page.getByRole("heading", { name: "Pick a time" }),
    ).toBeVisible();

    const tops = await readPickerTops(page);
    expect(tops.heading, `heading tops ${tops.heading}`).toHaveLength(1);
    expect(tops.picker, `picker tops ${tops.picker}`).toHaveLength(1);
  });

  test("a ?type= link opens that type", async ({ page }) => {
    const captured = await preparePublicBookingPage(page, {
      meetingTypes: MEETING_TYPES,
      search: "?type=type-quick",
    });
    await expect(typeButton(page, "Check-in")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      captured.slotQueries.every((q) => q.meetingTypeId === "type-quick"),
    ).toBe(true);
  });

  test("a retired type link offers a deliberate return to the picker", async ({
    page,
  }) => {
    const captured = await preparePublicBookingPage(page, {
      meetingTypes: MEETING_TYPES,
    });
    const retiredLink = new URL(page.url());
    retiredLink.searchParams.set("type", "gone");
    await page.goto(retiredLink.href);
    await expect(
      page.getByRole("heading", { name: "Meeting type unavailable" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Pick a time" }),
    ).toHaveCount(0);
    expect(captured.reservationPosts).toHaveLength(0);
    await page.getByRole("link", { name: "See other meeting types" }).click();
    await expect(typeButton(page, "Intro call")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page).not.toHaveURL(/[?&]type=/);
  });

  test("booking sends the picked type and its length", async ({ page }) => {
    const slot = buildBookableSlot(60);
    const captured = await preparePublicBookingPage(page, {
      meetingTypes: MEETING_TYPES,
      search: "?type=type-deep",
      slots: [slot],
    });
    await page
      .getByRole("button", { name: formatSlotButtonLabel(slot.slotStart) })
      .click();
    await page.getByLabel("Name").fill("Guest User");
    await page.getByLabel("Email").fill("guest@example.com");
    await page.getByRole("button", { name: "Confirm meeting" }).click();

    await expect.poll(() => captured.reservationPosts.length).toBe(1);
    expect(captured.reservationPosts[0]).toMatchObject({
      durationMinutes: 60,
      meetingTypeId: "type-deep",
    });
  });
});
