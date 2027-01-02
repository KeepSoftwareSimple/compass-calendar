import { expect, type Page, test } from "@playwright/test";
import {
  fillTitleAndSaveEventForm,
  getSavedEventsByTitle,
  prepareTimedCalendarPage,
} from "../utils/event-test-utils";

async function prepare(page: Page, path: string) {
  await page.addInitScript(() => {
    localStorage.setItem("compass.onboarding.has-seen-welcome", "true");
    localStorage.setItem(
      "compass.onboarding.has-seen-shortcut-showcase",
      "true",
    );
    localStorage.setItem("compass.onboarding.first-event-done", "dismissed");
    localStorage.setItem("compass.migration.demo-data-seed-v2", "completed");
  });
  await prepareTimedCalendarPage(page);
  if (path !== "/week") await page.goto(path);
}

async function timedPoint(page: Page, column: number, minute: number) {
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await expect(grid).toBeVisible();
  return grid.evaluate(
    (root, { column, minute }) => {
      const cols = root.querySelectorAll(
        "#timedColumns [data-grid-date], #gridColumnsTimed [data-grid-date]",
      );
      const cell =
        cols[column] ?? root.querySelectorAll("[data-grid-date]")[column];
      const hour = root.querySelector("[data-calendar-timed-grid-row]");
      if (!cell || !hour) throw new Error("Missing timed grid geometry");
      const box = root.getBoundingClientRect();
      const col = cell.getBoundingClientRect();
      return {
        x: col.left + col.width / 2,
        y:
          box.top +
          ((minute - 60) * hour.getBoundingClientRect().height) / 60 -
          root.scrollTop,
        date: cell.getAttribute("data-grid-date"),
      };
    },
    { column, minute },
  );
}

async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

for (const path of ["/week", "/day"]) {
  test(`${path}: drag to create, move, and resize a timed event`, async ({
    page,
  }) => {
    await prepare(page, path);
    const grid = page.getByRole("region", { name: "Timed events grid" });
    await grid.evaluate((el) => {
      el.scrollTop = 0;
    });
    const down = await timedPoint(page, 0, 180);
    const up = await timedPoint(page, 0, 255);
    const title = `Pointer test ${path}`;
    await drag(page, down, up);
    const form = page.getByRole("form");
    await expect(form.getByRole("textbox", { name: "Title" })).toBeVisible();
    await fillTitleAndSaveEventForm(page, title);
    const saved = () => getSavedEventsByTitle(page, title);
    const clock = (rows: Awaited<ReturnType<typeof saved>>) =>
      rows.map(({ startDate, endDate }) => [
        startDate.slice(0, 16),
        endDate.slice(0, 16),
      ]);
    await expect
      .poll(async () => clock(await saved()))
      .toEqual([[`${down.date}T03:00`, `${down.date}T04:15`]]);
    const card = page.getByRole("button", { name: `Timed event: ${title}` });
    const cardBox = await card.boundingBox();
    if (!cardBox) throw new Error("Missing saved event");
    const slotStart = await timedPoint(page, 0, 180);
    const destination = await timedPoint(page, path === "/week" ? 1 : 0, 240);
    const moveStart = {
      x: cardBox.x + cardBox.width / 2,
      y: cardBox.y + cardBox.height / 2,
    };
    const moveTo = {
      ...destination,
      y: moveStart.y + destination.y - slotStart.y,
    };
    await drag(page, moveStart, moveTo);
    await expect
      .poll(async () => clock(await saved()))
      .toEqual([[`${moveTo.date}T04:00`, `${moveTo.date}T05:15`]]);
    await expect(form.getByRole("textbox", { name: "Title" })).toBeHidden();

    const grip = card.locator('[data-grid-pointer-grip="end"]');
    const handle = await grip.boundingBox();
    if (!handle) throw new Error("Missing resize grip");
    const startResize = {
      x: handle.x + handle.width / 2,
      y: handle.y + handle.height / 2,
    };
    const halfHour =
      (await timedPoint(page, 0, 330)).y - (await timedPoint(page, 0, 300)).y;
    await drag(page, startResize, {
      x: startResize.x,
      y: startResize.y + halfHour,
    });
    await expect
      .poll(async () => clock(await saved()))
      .toEqual([[`${moveTo.date}T04:00`, `${moveTo.date}T05:45`]]);
    // A valid hover is not a drop: release beyond the grid, then reload.
    const finalBox = await card.boundingBox();
    if (!finalBox) throw new Error("Missing resized event");
    await page.mouse.move(
      finalBox.x + finalBox.width / 2,
      finalBox.y + finalBox.height / 2,
    );
    await page.mouse.down();
    const validHover = await timedPoint(page, 0, 300);
    await page.mouse.move(validHover.x, validHover.y, { steps: 8 });
    await page.mouse.move(validHover.x, 20, { steps: 8 });
    await page.mouse.up();
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(card).toBeVisible();
    expect(clock(await saved())).toEqual([
      [`${moveTo.date}T04:00`, `${moveTo.date}T05:45`],
    ]);
  });
}

test("Week: a dropped event never flashes back to where it started", async ({
  page,
}) => {
  await prepare(page, "/week");
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await grid.evaluate((el) => {
    el.scrollTop = 0;
  });
  const title = "Drop flash test";
  await drag(
    page,
    await timedPoint(page, 0, 180),
    await timedPoint(page, 0, 240),
  );
  await fillTitleAndSaveEventForm(page, title);
  const card = page.getByRole("button", { name: `Timed event: ${title}` });
  const cardBox = await card.boundingBox();
  if (!cardBox) throw new Error("Missing saved event");
  const x = cardBox.x + cardBox.width / 2;
  const y = cardBox.y + cardBox.height / 2;
  const twoHours =
    (await timedPoint(page, 0, 300)).y - (await timedPoint(page, 0, 180)).y;
  // The card's event-id attribute, so each frame finds it even if it remounts.
  const cardSelector = await card.evaluate((el) => {
    for (let node: Element | null = el; node; node = node.parentElement) {
      const attr = [...node.attributes].find(
        ({ name }) => name.includes("interaction") && name.endsWith("-id"),
      );
      if (attr) return `[${attr.name}="${attr.value}"]`;
    }
    return null;
  });
  if (!cardSelector) throw new Error("Missing card event id");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + twoHours, { steps: 10 });
  await expect(page.locator("[data-grid-pointer-preview]")).toBeVisible();
  // Sample every frame from the release on: a frame with no preview and the
  // card still at its pickup spot is the flash.
  await page.evaluate(
    ({ selector, top }) => {
      const frames: { preview: boolean; atPickup: boolean }[] = [];
      (window as unknown as { dropFrames: typeof frames }).dropFrames = frames;
      const sample = () => {
        const cards = [...document.querySelectorAll(selector)];
        frames.push({
          preview: Boolean(
            document.querySelector("[data-grid-pointer-preview]"),
          ),
          atPickup: cards.some(
            (el) => Math.abs(el.getBoundingClientRect().top - top) < 2,
          ),
        });
        if (frames.length < 90) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    },
    { selector: cardSelector, top: cardBox.y },
  );
  await page.mouse.up();
  await page.waitForFunction(
    () =>
      ((window as unknown as { dropFrames: unknown[] }).dropFrames?.length ??
        0) >= 90,
  );
  const frames = await page.evaluate(
    () =>
      (
        window as unknown as {
          dropFrames: { preview: boolean; atPickup: boolean }[];
        }
      ).dropFrames,
  );
  const settled = frames.at(-1);
  expect(settled).toEqual({ preview: false, atPickup: false });
  expect(frames.filter((f) => !f.preview && f.atPickup)).toEqual([]);
});

test("Week: a moved event's preview keeps its width and color", async ({
  page,
}) => {
  await prepare(page, "/week");
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await grid.evaluate((el) => {
    el.scrollTop = 0;
  });
  const title = "Preview color test";
  await drag(
    page,
    await timedPoint(page, 0, 180),
    await timedPoint(page, 0, 255),
  );
  await fillTitleAndSaveEventForm(page, title);
  const card = page.getByRole("button", { name: `Timed event: ${title}` });
  const cardBox = await card.boundingBox();
  if (!cardBox) throw new Error("Missing saved event");
  const x = cardBox.x + cardBox.width / 2;
  const y = cardBox.y + cardBox.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 8 });
  const preview = page.locator("[data-grid-pointer-preview]");
  await expect(preview).toBeVisible();
  const previewBox = await preview.boundingBox();
  expect(Math.abs((previewBox?.width ?? 0) - cardBox.width)).toBeLessThan(2);
  const fill = await preview.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  const pageFill = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  expect(fill).not.toBe(pageFill);
  expect(fill).not.toBe("rgb(255, 255, 255)");
  await page.keyboard.press("Escape");
  await page.mouse.up();
});

test("Week: a dragged 15-minute event keeps its text size and weight", async ({
  page,
}) => {
  await prepare(page, "/week");
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await grid.evaluate((el) => {
    el.scrollTop = 0;
  });
  const title = "Short drag";
  await drag(
    page,
    await timedPoint(page, 0, 180),
    await timedPoint(page, 0, 195),
  );
  await fillTitleAndSaveEventForm(page, title);
  const card = page.getByRole("button", { name: `Timed event: ${title}` });
  const cardBox = await card.boundingBox();
  if (!cardBox) throw new Error("Missing saved event");
  const textLook = (root: Element, text: string) => {
    const span = [...root.querySelectorAll("span")].find((el) =>
      el.textContent?.includes(text),
    );
    if (!span) throw new Error("Missing title text");
    const style = getComputedStyle(span);
    return {
      size: style.fontSize,
      weight: style.fontWeight,
      family: style.fontFamily,
    };
  };
  const resting = await card.evaluate(textLook, title);
  const x = cardBox.x + cardBox.width / 2;
  const y = cardBox.y + cardBox.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 8 });
  const preview = page.locator("[data-grid-pointer-preview]");
  await expect(preview).toBeVisible();
  expect(await preview.evaluate(textLook, title)).toEqual(resting);
  await page.keyboard.press("Escape");
  await page.mouse.up();
});

test("Week: a new range is drawn in the default color with no outline", async ({
  page,
}) => {
  await prepare(page, "/week");
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await grid.evaluate((el) => {
    el.scrollTop = 0;
  });
  const from = await timedPoint(page, 0, 180);
  const to = await timedPoint(page, 0, 255);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  const preview = page.locator("[data-grid-pointer-preview]");
  await expect(preview).toBeVisible();
  const look = await preview.evaluate((el) => {
    const style = getComputedStyle(el);
    return { fill: style.backgroundColor, border: style.borderTopWidth };
  });
  const pageFill = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  expect(look.fill).not.toBe(pageFill);
  expect(look.fill).not.toBe("rgb(255, 255, 255)");
  expect(look.border).toBe("0px");
  await page.mouse.up();
  const draft = page.locator('[data-grid-event-surface="draft"]');
  await expect(draft).toBeVisible();
  // The draft on release keeps the color the range was drawn in.
  expect(
    await draft.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe(look.fill);
});

test("Week: a dragged event takes the width of the day it's over", async ({
  page,
}) => {
  await prepare(page, "/week");
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await grid.evaluate((el) => {
    el.scrollTop = 0;
  });
  // Two events on the same day that don't overlap yet.
  for (const [title, start] of [
    ["Overlap width A", 180],
    ["Overlap width B", 300],
  ] as const) {
    await drag(
      page,
      await timedPoint(page, 0, start),
      await timedPoint(page, 0, start + 75),
    );
    await fillTitleAndSaveEventForm(page, title);
  }
  const card = page.getByRole("button", {
    name: "Timed event: Overlap width B",
  });
  const lone = await card.boundingBox();
  if (!lone) throw new Error("Missing event");
  const x = lone.x + lone.width / 2;
  const y = lone.y + lone.height / 2;
  const overA =
    y -
    ((await timedPoint(page, 0, 300)).y - (await timedPoint(page, 0, 180)).y);
  const freeDay = (await timedPoint(page, 1, 300)).x;
  const preview = page.locator("[data-grid-pointer-preview]");
  const previewWidth = async () => (await preview.boundingBox())?.width ?? 0;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Over A it narrows to share the slot.
  await page.mouse.move(x, overA, { steps: 10 });
  await expect.poll(previewWidth).toBeLessThan(lone.width - 10);
  // Over a day with nothing else on it, it's full width again.
  await page.mouse.move(freeDay, overA, { steps: 10 });
  await expect
    .poll(async () => Math.abs((await previewWidth()) - lone.width))
    .toBeLessThan(2);
  const shown = await preview.boundingBox();
  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  const dropped = await card.boundingBox();
  expect(Math.abs((dropped?.x ?? 0) - (shown?.x ?? 0))).toBeLessThan(2);
  expect(Math.abs((dropped?.width ?? 0) - (shown?.width ?? 0))).toBeLessThan(2);
});

test("Week: an event opened with a click can still be dragged", async ({
  page,
}) => {
  await prepare(page, "/week");
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await grid.evaluate((el) => {
    el.scrollTop = 0;
  });
  const title = "Opened then dragged";
  await drag(
    page,
    await timedPoint(page, 0, 180),
    await timedPoint(page, 0, 255),
  );
  await fillTitleAndSaveEventForm(page, title);
  const card = page.getByRole("button", { name: `Timed event: ${title}` });
  const titleBox = page.getByRole("form").getByRole("textbox", {
    name: "Title",
  });
  const start = await card.boundingBox();
  if (!start) throw new Error("Missing saved event");
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  const hour =
    (await timedPoint(page, 0, 240)).y - (await timedPoint(page, 0, 180)).y;

  await page.mouse.click(x, y);
  await expect(titleBox).toHaveValue(title);
  // Nothing edited yet: the drag closes the form and moves the event.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + hour, { steps: 8 });
  await expect(page.locator("[data-grid-pointer-preview]")).toBeVisible();
  await page.mouse.up();
  await expect(page.getByRole("form")).toHaveCount(0);
  await expect
    .poll(async () => (await card.boundingBox())?.y ?? 0)
    .toBeGreaterThan(start.y + hour / 2);

  // With an edit typed, the form stays and the event stays put.
  const moved = await card.boundingBox();
  if (!moved) throw new Error("Missing moved event");
  await page.mouse.click(x, moved.y + moved.height / 2);
  await expect(titleBox).toHaveValue(title);
  await titleBox.fill(`${title} edited`);
  await page.mouse.move(x, moved.y + moved.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, moved.y + moved.height / 2 + hour, { steps: 8 });
  await expect(page.locator("[data-grid-pointer-preview]")).toHaveCount(0);
  await page.mouse.up();
  await expect(titleBox).toHaveValue(`${title} edited`);
});

for (const path of ["/week", "/day"]) {
  test(`${path}: a click outside a new draft discards it`, async ({ page }) => {
    await prepare(page, path);
    const grid = page.getByRole("region", { name: "Timed events grid" });
    await grid.evaluate((el) => {
      el.scrollTop = 0;
    });
    const slot = await timedPoint(page, 0, 180);
    await page.mouse.click(slot.x, slot.y);
    const title = page
      .getByRole("form")
      .getByRole("textbox", { name: "Title" });
    await expect(title).toBeVisible();

    // The dismissing click only dismisses: it must not start another draft.
    const elsewhere = await timedPoint(page, 0, 420);
    await page.mouse.click(elsewhere.x, elsewhere.y);
    await expect(page.getByRole("form")).toHaveCount(0);

    await page.mouse.click(slot.x, slot.y);
    await expect(title).toBeVisible();
  });
}

test("Week: a resize past the top of the grid stops at the first hour", async ({
  page,
}) => {
  await prepare(page, "/week");
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await grid.evaluate((el) => {
    el.scrollTop = 0;
  });
  const title = "Pointer edge test";
  await drag(
    page,
    await timedPoint(page, 0, 180),
    await timedPoint(page, 0, 255),
  );
  await fillTitleAndSaveEventForm(page, title);
  const saved = () => getSavedEventsByTitle(page, title);
  const clock = (rows: Awaited<ReturnType<typeof saved>>) =>
    rows.map(({ startDate, endDate }) => [
      startDate.slice(11, 16),
      endDate.slice(11, 16),
    ]);
  await expect
    .poll(async () => clock(await saved()))
    .toEqual([["03:00", "04:15"]]);

  const card = page.getByRole("button", { name: `Timed event: ${title}` });
  const handle = await card
    .locator('[data-grid-pointer-grip="start"]')
    .boundingBox();
  const allDay = await page
    .getByRole("region", { name: "All-day events" })
    .boundingBox();
  if (!handle || !allDay) throw new Error("Missing grip or all-day row");
  const x = handle.x + handle.width / 2;
  await page.mouse.move(x, handle.y + handle.height / 2);
  await page.mouse.down();
  // Overshoot into the all-day row, as a hand does while reaching for 1 AM.
  await page.mouse.move(x, allDay.y + allDay.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(async () => clock(await saved()))
    .toEqual([["01:00", "04:15"]]);
});

for (const { name, width, direction, cancel } of [
  { name: "next week", width: 1440, direction: 1, cancel: false },
  { name: "previous window", width: 900, direction: -1, cancel: false },
  { name: "cancel after paging", width: 1440, direction: 1, cancel: true },
]) {
  test(`Week: ${name} while dragging an event`, async ({ page }) => {
    await page.setViewportSize({ width, height: 940 });
    await prepare(page, "/week");
    const grid = page.getByRole("region", { name: "Timed events grid" });
    await grid.evaluate((el) => {
      el.scrollTop = 0;
    });
    const initial = await timedPoint(page, 0, 180);
    const title = `Paging pointer test: ${name}`;
    await drag(page, initial, await timedPoint(page, 0, 255));
    await fillTitleAndSaveEventForm(page, title);
    const card = page.getByRole("button", { name: `Timed event: ${title}` });
    const cardBox = await card.boundingBox();
    const gridBox = await grid.boundingBox();
    if (!cardBox || !gridBox) throw new Error("Missing pointer test geometry");

    const x = cardBox.x + cardBox.width / 2;
    const y = cardBox.y + cardBox.height / 2;
    const previousURL = page.url();
    const firstColumnLeft = await grid.evaluate(
      (el) =>
        el.querySelector("[data-grid-date]")!.getBoundingClientRect().left,
    );
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(
      direction > 0 ? gridBox.x + gridBox.width - 5 : firstColumnLeft + 5,
      y,
      { steps: 8 },
    );
    await expect.poll(() => page.url()).not.toBe(previousURL);
    // The URL changes before the new days are drawn: wait for those too.
    await expect
      .poll(async () => (await timedPoint(page, 0, 180)).date)
      .not.toBe(initial.date);
    const target = await timedPoint(page, 1, 180);
    expect(target.date).not.toBe(initial.date);
    expect(
      direction * (Date.parse(target.date!) - Date.parse(initial.date!)),
    ).toBeGreaterThan(0);
    await page.mouse.move(target.x, y, { steps: 6 });
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();

    const saved = () => getSavedEventsByTitle(page, title);
    const expectedDate = cancel ? initial.date : target.date;
    await expect
      .poll(async () =>
        (await saved()).map(({ startDate, endDate }) => [
          startDate.slice(0, 16),
          endDate.slice(0, 16),
        ]),
      )
      .toEqual([[`${expectedDate}T03:00`, `${expectedDate}T04:15`]]);
    if (!cancel) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(card).toBeVisible();
    }
  });
}

test("Week: an all-day range keeps its duration across a page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  await prepare(page, "/week");
  const columns = page.locator("#allDayColumns").getByRole("columnheader");
  const point = async (index: number) => {
    const column = columns.nth(index);
    const box = await column.boundingBox();
    if (!box) throw new Error("Missing all-day column");
    return {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      right: box.x + box.width,
      date: (await column.getAttribute("data-grid-date"))!,
    };
  };
  await drag(page, await point(0), await point(1));
  const title = "Cross-week all-day range";
  await fillTitleAndSaveEventForm(page, title);
  const card = page.getByRole("button", { name: `All-day event: ${title}` });
  const box = await card.boundingBox();
  if (!box) throw new Error("Missing saved all-day event");

  const last = await point((await columns.count()) - 1);
  const before = await point(0);
  const y = box.y + box.height / 2;
  // Grab within the first day of the two-day event.
  await page.mouse.move(before.x, y);
  await page.mouse.down();
  await page.mouse.move(last.right - 5, y, { steps: 8 });
  // Columns have no box while the week is being swapped, so retry the read.
  let start = before;
  let exclusiveEnd = before;
  await expect(async () => {
    expect((await point(0)).date).not.toBe(before.date);
    [start, exclusiveEnd] = await Promise.all([point(1), point(3)]);
  }).toPass({ timeout: 10_000 });
  await page.mouse.move(start.x, start.y, { steps: 8 });
  await page.mouse.up();

  await expect
    .poll(async () =>
      (await getSavedEventsByTitle(page, title)).map(
        ({ startDate, endDate }) => [
          startDate.slice(0, 10),
          endDate.slice(0, 10),
        ],
      ),
    )
    .toEqual([[start.date, exclusiveEnd.date]]);
});

test("Week: picking times passes over events and every drag adds a slot", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  await prepare(page, "/week");
  const grid = page.getByRole("region", { name: "Timed events grid" });
  await grid.evaluate((el) => {
    el.scrollTop = 0;
  });
  // The last visible day is still ahead of the test clock, so its times can
  // be offered.
  const lastDay = await grid.evaluate(
    (root) =>
      root.querySelectorAll(
        "#timedColumns [data-grid-date], #gridColumnsTimed [data-grid-date]",
      ).length - 1,
  );
  expect(
    ((await timedPoint(page, lastDay, 180)).date ?? "") > "2026-04-24",
  ).toBe(true);
  const title = "Busy while picking";
  await drag(
    page,
    await timedPoint(page, lastDay, 180),
    await timedPoint(page, lastDay, 255),
  );
  await fillTitleAndSaveEventForm(page, title);
  const card = page.getByRole("button", { name: `Timed event: ${title}` });
  await expect(card).toBeVisible();

  const share = page.getByRole("button", { name: "Share availability" });
  await share.click();
  const panel = page.getByRole("region", { name: "Share availability" });
  await expect(panel).toBeVisible();
  await expect(share).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("a");
  await expect(panel).toHaveCount(0);
  await page.keyboard.press("a");
  await expect(panel).toBeVisible();
  const picked = page
    .getByRole("list", { name: "Picked times" })
    .getByRole("listitem");
  await expect(
    page.getByRole("region", { name: "Share availability" }),
  ).toBeVisible();

  // A click on an event offers that time instead of opening the event.
  const cardBox = await card.boundingBox();
  if (!cardBox) throw new Error("Missing saved event");
  await page.mouse.click(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2,
  );
  await expect(picked).toHaveCount(1);
  await expect(page.getByRole("form")).toHaveCount(0);

  // A drag names its block a slot, and every drag adds one.
  for (const [index, minute] of [360, 480, 600].entries()) {
    const from = await timedPoint(page, lastDay, minute);
    const to = await timedPoint(page, lastDay, minute + 60);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await expect(page.locator("[data-grid-pointer-preview]")).toHaveText(
      /^New slot/,
    );
    await page.mouse.up();
    await expect(picked).toHaveCount(index + 2);
  }
  expect(await getSavedEventsByTitle(page, title)).toHaveLength(1);
});
