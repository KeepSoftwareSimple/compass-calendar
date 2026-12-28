import { expect, test } from "@playwright/test";
import {
  prepareGuestMeetingSetup,
  preparePublicBookingConfirmedPage,
  SETUP_WIZARD_FORWARD_BUTTON,
} from "./booking-harness";

// A small phone (iPhone SE width) with touch, where layout bugs show first.
test.use({
  viewport: { width: 375, height: 740 },
  isMobile: true,
  hasTouch: true,
});

const MIN_TAP_TARGET_PX = 44;

test("confirmation buttons keep a full tap target when stacked on a phone", async ({
  page,
}) => {
  await preparePublicBookingConfirmedPage(page);
  const editDetails = page.getByRole("button", { name: "Edit details" });
  await expect(editDetails).toBeVisible();
  const box = await editDetails.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
});

test("setup hours fit a long time like 12:30 PM on a phone", async ({
  page,
}) => {
  await prepareGuestMeetingSetup(page, { standalone: true });
  await page
    .getByRole("button", { name: SETUP_WIZARD_FORWARD_BUTTON })
    .first()
    .click();
  const start = page.getByRole("combobox").first();
  await start.selectOption({ label: "12:30 PM" });
  // The selected label must fit inside the select, not run under its arrow.
  const fits = await start.evaluate((select) => {
    const probe = document.createElement("span");
    const style = getComputedStyle(select);
    probe.style.font = style.font;
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    probe.textContent = (select as HTMLSelectElement).selectedOptions[0]
      ?.text as string;
    document.body.append(probe);
    const textWidth = probe.getBoundingClientRect().width;
    probe.remove();
    const arrowAndPadding = 20 + Number.parseFloat(style.paddingLeft);
    return select.clientWidth >= textWidth + arrowAndPadding;
  });
  expect(fits).toBe(true);
});
