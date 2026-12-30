import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  fillTitleAndSaveEventForm,
  getSavedEventsByTitle,
  getViewSwitcherButton,
} from "../utils/event-test-utils";
import {
  monthReferenceDates,
  monthReferenceTitles,
  prepareMonthReferencePage,
  seedMonthReferenceLocalEvents,
} from "../utils/month-week-reference.fixture";

async function setupMonthDragPage(page: Page, path: string) {
  await prepareMonthReferencePage(page, true);
  // Demo events are seeded asynchronously on first boot. If that write lands
  // after the fixture replaces the events, demo events sit beside the fixture
  // ones, day counts change, and the cell/chip locators below never match.
  await page.addInitScript(() => {
    localStorage.setItem("compass.migration.demo-data-seed-v2", "completed");
  });
  await page.route("**/api/session/refresh", (route) =>
    route.fulfill({ status: 401, json: { message: "unauthorised" } }),
  );
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(getViewSwitcherButton(page)).toBeVisible();
  await seedMonthReferenceLocalEvents(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("grid", { name: "May 2026 calendar" }),
  ).toBeVisible();
}

async function dragChipToCell(
  chip: Locator,
  targetCell: Locator,
  { metaKey = false }: { metaKey?: boolean } = {},
) {
  await chip.evaluate(
    (button, [target, metaKey]) => {
      if (!(target instanceof HTMLElement)) {
        throw new Error("Expected a month grid cell target.");
      }
      const pointerId = 1;
      const startRect = button.getBoundingClientRect();
      const endRect = target.getBoundingClientRect();
      const startX = startRect.left + startRect.width / 2;
      const startY = startRect.top + startRect.height / 2;
      const endX = endRect.left + endRect.width / 2;
      const endY = endRect.top + 24;
      const down = new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: startX,
        clientY: startY,
        pointerId,
        button: 0,
        pointerType: "mouse",
        metaKey,
      });
      button.dispatchEvent(down);
      for (let step = 1; step <= 12; step += 1) {
        const t = step / 12;
        window.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            clientX: startX + (endX - startX) * t,
            clientY: startY + (endY - startY) * t,
            pointerId,
            pointerType: "mouse",
            metaKey,
          }),
        );
      }
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          clientX: endX,
          clientY: endY,
          pointerId,
          button: 0,
          pointerType: "mouse",
          metaKey,
        }),
      );
    },
    [await targetCell.elementHandle(), metaKey] as const,
  );
}

test.describe("Month drag move", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("persists a timed event on another day after drag and reload", async ({
    page,
  }) => {
    const title = monthReferenceTitles.packed[0];
    await setupMonthDragPage(page, `/month/${monthReferenceDates.packed}`);
    const origin = page.getByRole("gridcell", {
      name: /May 4, 2026, 3 events/,
    });
    const target = page.getByRole("gridcell", {
      name: /May 6, 2026,/,
    });
    const chip = origin.getByRole("button", { name: new RegExp(title, "i") });
    await dragChipToCell(chip, target);
    await expect
      .poll(async () =>
        (await getSavedEventsByTitle(page, title)).some((row) =>
          row.startDate.startsWith("2026-05-06"),
        ),
      )
      .toBe(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      target.getByRole("button", { name: new RegExp(title, "i") }),
    ).toBeVisible();
    const saved = await getSavedEventsByTitle(page, title);
    expect(saved.some((row) => row.startDate.startsWith("2026-05-06"))).toBe(
      true,
    );
  });

  test("drags an event that was opened with a click", async ({ page }) => {
    const title = monthReferenceTitles.packed[0];
    await setupMonthDragPage(page, `/month/${monthReferenceDates.packed}`);
    const origin = page.getByRole("gridcell", {
      name: /May 4, 2026, 3 events/,
    });
    const target = page.getByRole("gridcell", {
      name: /May 6, 2026,/,
    });
    const chip = origin.getByRole("button", { name: new RegExp(title, "i") });
    const from = await chip.boundingBox();
    const to = await target.boundingBox();
    if (!from || !to) throw new Error("Missing month geometry");
    const x = from.x + from.width / 2;
    const y = from.y + from.height / 2;
    await page.mouse.click(x, y);
    await expect(
      page.getByRole("form").getByRole("textbox", { name: "Title" }),
    ).toHaveValue(title);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 30, { steps: 10 });
    await page.mouse.up();
    await expect(page.getByRole("form")).toHaveCount(0);
    await expect
      .poll(async () =>
        (await getSavedEventsByTitle(page, title)).some((row) =>
          row.startDate.startsWith("2026-05-06"),
        ),
      )
      .toBe(true);
  });

  test("shows the recurring series ask after a drag drop", async ({ page }) => {
    await setupMonthDragPage(
      page,
      `/month/${monthReferenceDates.firstOccurrence}`,
    );
    const origin = page.getByRole("gridcell", {
      name: /May 3, 2026, 1 event/,
    });
    const target = page.getByRole("gridcell", {
      name: /May 4, 2026,/,
    });
    const chip = origin.getByRole("button", {
      name: new RegExp(monthReferenceTitles.series, "i"),
    });
    await dragChipToCell(chip, target);
    await expect
      .poll(() =>
        page.getByText("Only this one so far. Apply to series?").isVisible(),
      )
      .toBe(true);
    await expect(page.getByText("while moving to skip this.")).toBeVisible();
  });

  test("moves one repeat without the series ask when Mod is held", async ({
    page,
  }) => {
    await setupMonthDragPage(
      page,
      `/month/${monthReferenceDates.firstOccurrence}`,
    );
    const origin = page.getByRole("gridcell", {
      name: /May 3, 2026, 1 event/,
    });
    const target = page.getByRole("gridcell", {
      name: /May 4, 2026,/,
    });
    const chip = origin.getByRole("button", {
      name: new RegExp(monthReferenceTitles.series, "i"),
    });
    await dragChipToCell(chip, target, { metaKey: true });
    await expect(
      origin.getByRole("button", {
        name: new RegExp(monthReferenceTitles.series, "i"),
      }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Only this one so far. Apply to series?"),
    ).toBeHidden();
  });

  test("Escape cancels an in-flight drag without moving the event", async ({
    page,
  }) => {
    const title = monthReferenceTitles.packed[1];
    await setupMonthDragPage(page, `/month/${monthReferenceDates.packed}`);
    const origin = page.getByRole("gridcell", {
      name: /May 4, 2026, 3 events/,
    });
    const target = page.getByRole("gridcell", {
      name: /May 6, 2026,/,
    });
    const chip = origin.getByRole("button", { name: new RegExp(title, "i") });
    await chip.evaluate(
      (button, target) => {
        if (!(target instanceof HTMLElement)) throw new Error("no target");
        const pointerId = 3;
        const s = button.getBoundingClientRect();
        const e = target.getBoundingClientRect();
        const startX = s.left + s.width / 2;
        const startY = s.top + s.height / 2;
        const endX = e.left + e.width / 2;
        const endY = e.top + 24;
        button.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            clientX: startX,
            clientY: startY,
            pointerId,
            button: 0,
            pointerType: "mouse",
          }),
        );
        for (let step = 1; step <= 8; step += 1) {
          const t = step / 8;
          window.dispatchEvent(
            new PointerEvent("pointermove", {
              bubbles: true,
              clientX: startX + (endX - startX) * t,
              clientY: startY + (endY - startY) * t,
              pointerId,
              pointerType: "mouse",
            }),
          );
        }
        (
          window as Window & { __monthDragCancelPointerId?: number }
        ).__monthDragCancelPointerId = pointerId;
        (
          window as Window & { __monthDragCancelUp?: { x: number; y: number } }
        ).__monthDragCancelUp = { x: endX, y: endY };
      },
      await target.elementHandle(),
    );
    await expect(target).toHaveAttribute("data-month-drop-day");
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      const pointerId = (
        window as Window & { __monthDragCancelPointerId?: number }
      ).__monthDragCancelPointerId;
      const up = (
        window as Window & { __monthDragCancelUp?: { x: number; y: number } }
      ).__monthDragCancelUp;
      if (pointerId === undefined || !up) return;
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          clientX: up.x,
          clientY: up.y,
          pointerId,
          button: 0,
          pointerType: "mouse",
        }),
      );
    });
    await expect(
      origin.getByRole("button", { name: new RegExp(title, "i") }),
    ).toBeVisible();
    await expect(
      target.getByRole("button", { name: new RegExp(title, "i") }),
    ).toHaveCount(0);
  });

  test("treats a small pointer movement as a click that opens the editor", async ({
    page,
  }) => {
    const title = monthReferenceTitles.packed[2];
    await setupMonthDragPage(page, `/month/${monthReferenceDates.packed}`);
    const origin = page.getByRole("gridcell", {
      name: /May 4, 2026, 3 events/,
    });
    const chip = origin.getByRole("button", { name: new RegExp(title, "i") });
    const chipBox = await chip.boundingBox();
    if (!chipBox) throw new Error("missing chip layout");
    await page.mouse.move(chipBox.x + 6, chipBox.y + 6);
    await page.mouse.down();
    await page.mouse.move(chipBox.x + 9, chipBox.y + 8);
    await page.mouse.up();
    const details = page.getByRole("region", { name: "Event details" });
    await expect(details).toBeVisible();
    await expect(details.getByLabel(/title/i)).toHaveValue(
      new RegExp(title, "i"),
    );
  });
});

test("Month mouse range creates and resizes an all-day event", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setupMonthDragPage(page, `/month/${monthReferenceDates.packed}`);
  const cell = (day: number) =>
    page.getByRole("gridcell", { name: new RegExp(`May ${day}, 2026,`) });
  const pointInCell = async (day: number) => {
    const box = await cell(day).boundingBox();
    if (!box) throw new Error("Missing day cell");
    return { x: box.x + box.width / 2, y: box.y + box.height - 10 };
  };
  const first = await pointInCell(6);
  const last = await pointInCell(7);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await page.mouse.move(last.x, last.y, { steps: 10 });
  await page.mouse.up();

  const title = "Mouse all-day range";
  await fillTitleAndSaveEventForm(page, title);
  await expect
    .poll(() => getSavedEventsByTitle(page, title))
    .toEqual([{ title, startDate: "2026-05-06", endDate: "2026-05-08" }]);

  const chip = cell(7).getByRole("button", { name: new RegExp(title) });
  const handle = await chip
    .locator('[data-grid-pointer-grip="end"]')
    .boundingBox();
  if (!handle) throw new Error("Missing right resize grip");
  const next = await pointInCell(8);
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(next.x, next.y, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(() => getSavedEventsByTitle(page, title))
    .toEqual([{ title, startDate: "2026-05-06", endDate: "2026-05-09" }]);
});

test.describe("Month mouse and trackpad", () => {
  const cell = (page: Page, name: string) =>
    page.getByRole("gridcell", { name: new RegExp(`${name}, 2026,`) });
  const center = async (locator: Locator) => {
    const box = await locator.boundingBox();
    if (!box) throw new Error("Missing month geometry");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const startsOn = async (page: Page, title: string) =>
    (await getSavedEventsByTitle(page, title)).map(({ startDate, endDate }) => [
      startDate.slice(0, 16),
      endDate.slice(0, 16),
    ]);

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupMonthDragPage(page, `/month/${monthReferenceDates.packed}`);
  });

  test("a dragged event stays under the mouse and the grid keeps its size", async ({
    page,
  }) => {
    const title = monthReferenceTitles.packed[0];
    const grid = page.getByRole("grid", { name: "May 2026 calendar" });
    // With the sidebar closed, opening the day after a drop resized the grid.
    await page
      .getByRole("button", { name: /sidebar/i })
      .first()
      .click();
    await expect
      .poll(async () => (await grid.boundingBox())?.width ?? 0)
      .toBeGreaterThan(1407);
    const before = await grid.boundingBox();
    const chip = cell(page, "May 4").getByRole("button", {
      name: new RegExp(title),
    });
    const box = await chip.boundingBox();
    if (!box) throw new Error("Missing chip");
    const target = await center(cell(page, "May 20"));
    await page.mouse.move(box.x + 10, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 10 });
    const preview = page
      .locator('[aria-hidden="true"].fixed')
      .filter({ hasText: title });
    await expect
      .poll(async () => {
        const now = await preview.boundingBox();
        return now && [now.x, now.y, now.width].map(Math.round);
      })
      .toEqual([target.x - 10, target.y - 8, box.width].map(Math.round));
    await page.mouse.up();
    await expect(
      cell(page, "May 20").getByRole("button", { name: new RegExp(title) }),
    ).toBeVisible();
    await expect(preview).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText([
      "Moved to Wednesday, May 20.",
    ]);
    expect(await grid.boundingBox()).toEqual(before);
  });

  test("moves an event that runs past midnight", async ({ page }) => {
    const title = monthReferenceTitles.overnight;
    const [[start, end]] = await startsOn(page, title);
    expect([start.slice(0, 10), end.slice(0, 10)]).toEqual([
      "2026-05-07",
      "2026-05-08",
    ]);
    const from = await center(
      cell(page, "May 7").getByRole("button", { name: new RegExp(title) }),
    );
    const to = await center(cell(page, "May 20"));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await expect(cell(page, "May 21")).toHaveAttribute("data-month-drop-day");
    await page.mouse.up();
    await expect
      .poll(() => startsOn(page, title))
      .toEqual([
        [`2026-05-20${start.slice(10)}`, `2026-05-21${end.slice(10)}`],
      ]);
  });

  test("holding an event at the edge turns the month", async ({ page }) => {
    const title = monthReferenceTitles.packed[1];
    const from = await center(
      cell(page, "May 4").getByRole("button", { name: new RegExp(title) }),
    );
    const edge = await cell(page, "May 16").boundingBox();
    if (!edge) throw new Error("Missing edge cell");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(edge.x + edge.width - 6, edge.y + 60, { steps: 10 });
    await expect(
      page.getByRole("grid", { name: "June 2026 calendar" }),
    ).toBeVisible();
    const to = await center(cell(page, "June 17"));
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await expect(cell(page, "June 17")).toHaveAttribute("data-month-drop-day");
    await page.mouse.up();
    await expect
      .poll(async () => (await startsOn(page, title))[0]?.[0]?.slice(0, 10))
      .toBe("2026-06-17");
    await expect(
      cell(page, "June 17").getByRole("button", { name: new RegExp(title) }),
    ).toBeVisible();
  });

  test("clicking another event opens it, unless the open one has edits", async ({
    page,
  }) => {
    const [first, second] = monthReferenceTitles.spread;
    const day = cell(page, "May 6");
    const field = page
      .getByRole("form")
      .getByRole("textbox", { name: "Title" });
    await day.getByRole("button", { name: new RegExp(first) }).click();
    await expect(field).toHaveValue(first);
    await day.getByRole("button", { name: new RegExp(second) }).click();
    await expect(field).toHaveValue(second);
    await field.fill("Edited title");
    await day.getByRole("button", { name: new RegExp(first) }).click();
    await expect(field).toHaveValue("Edited title");
  });

  test("one vertical swipe turns one month", async ({ page }) => {
    const swipe = (direction: 1 | -1) =>
      cell(page, "(May|June) 20").evaluate((target, direction) => {
        // A trackpad swipe: it speeds up, then coasts to a stop.
        for (const speed of [10, 30, 60, 80, 60, 40, 25, 12, 6, 3])
          target.dispatchEvent(
            new WheelEvent("wheel", {
              bubbles: true,
              cancelable: true,
              deltaY: speed * direction,
            }),
          );
      }, direction);
    await swipe(1);
    await expect(
      page.getByRole("grid", { name: "June 2026 calendar" }),
    ).toBeVisible();
    await swipe(-1);
    await expect(
      page.getByRole("grid", { name: "May 2026 calendar" }),
    ).toBeVisible();
  });
});
