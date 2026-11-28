import { expect, test } from "@playwright/test";
import { seedLocalEvents } from "../utils/local-event-seed.util";

test("skim a life week, zoom, open its events, and return to the same dot", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("compass.onboarding.has-seen-life-view-intro", "true");
    localStorage.setItem(
      "compass.life.preferences",
      JSON.stringify({
        birthDate: "2020-01-01",
        lifespan: 15,
        variation: "average",
      }),
    );
  });
  await page.goto("/week/2020-01-08", { waitUntil: "domcontentloaded" });
  await seedLocalEvents(page, [
    {
      id: "aabbaa112233445566778899",
      content: { kind: "details", title: "Dinner with Jo", description: "" },
      schedule: {
        kind: "timed",
        start: "2020-01-10T17:00:00.000Z",
        end: "2020-01-10T18:00:00.000Z",
        timeZone: "UTC",
      },
      createdAt: "2020-01-01T00:00:00.000Z",
    },
    ...Array.from({ length: 40 }, (_, index) => ({
      id: (index + 1).toString(16).padStart(24, "0"),
      content: {
        kind: "details",
        title: `Calendar event ${index + 1}`,
        description: "",
      },
      schedule: {
        kind: "timed",
        start: "2020-01-11T17:00:00.000Z",
        end: "2020-01-11T18:00:00.000Z",
        timeZone: "UTC",
      },
      createdAt: "2020-01-01T00:00:00.000Z",
    })),
  ]);
  await page.goto("/life", { waitUntil: "domcontentloaded" });
  const dot = page.getByRole("button", { name: "Year 1, Week 2", exact: true });
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  const preview = sidebar.getByRole("region", { name: "Week preview" });
  const events = preview.getByRole("region", { name: "Week events" });
  const quote = sidebar.getByRole("blockquote");
  const quoteBefore = await quote.boundingBox();
  const quoteText = await quote.textContent();
  await dot.hover();
  await expect(preview.getByText("Dinner with Jo")).toHaveCount(0);
  await dot.click();
  await expect(events.getByText("Dinner with Jo")).toBeInViewport();
  expect(await quote.boundingBox()).toEqual(quoteBefore);
  await expect(quote).toHaveText(quoteText ?? "");
  const lastEvent = events.getByRole("listitem").last();
  await expect(lastEvent).not.toBeInViewport();
  const divider = sidebar.getByRole("separator", {
    name: "Resize week preview",
  });
  const eventsHeight = () => events.evaluate((element) => element.clientHeight);
  const originalHeight = await eventsHeight();
  await page.keyboard.press("ControlOrMeta+5");
  await expect(divider).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect.poll(eventsHeight).toBeGreaterThan(originalHeight);
  await page.keyboard.press("ArrowDown");
  await expect.poll(eventsHeight).toBe(originalHeight);
  await page.keyboard.press("Home");
  await expect(divider).toHaveAttribute("aria-valuenow", "20");
  await page.keyboard.press("End");
  await expect(divider).toHaveAttribute("aria-valuenow", "75");
  const dividerBox = await divider.boundingBox();
  if (!dividerBox)
    throw new Error("Week preview divider is outside the sidebar");
  const x = dividerBox.x + dividerBox.width / 2;
  const y = dividerBox.y + dividerBox.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 40);
  await page.mouse.up();
  await expect(divider).not.toHaveAttribute("aria-valuenow", "75");
  await page.keyboard.press("Enter");
  await expect.poll(eventsHeight).toBe(originalHeight);
  await preview.getByRole("button", { name: "Open week in calendar" }).focus();
  await page.keyboard.press("Tab");
  await expect(events).toBeFocused();
  await page.keyboard.press("End");
  await expect(lastEvent).toBeInViewport();
  expect(await quote.boundingBox()).toEqual(quoteBefore);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByText("200%", { exact: true })).toBeVisible();
  await dot.focus();
  await dot.press("ArrowRight");
  await expect(preview.getByText("No events this week.")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(preview.getByText("Dinner with Jo")).toBeVisible();
  await expect(dot).toHaveAttribute("aria-keyshortcuts", "Enter");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/week\/2020-01-08/);
  await expect(
    page.getByRole("button", { name: "Dinner with Jo" }).first(),
  ).toBeVisible();
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(dot).toBeFocused();
  await expect(preview.getByText("Dinner with Jo")).toBeVisible();
  await expect(page.getByText("200%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(page.getByRole("button", { name: "Zoom out" })).toBeDisabled();
});

test.describe("touch exploration", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("tap a week, close the sidebar, and keep the dot in view while zooming", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "compass.onboarding.has-seen-life-view-intro",
        "true",
      );
      localStorage.setItem(
        "compass.life.preferences",
        JSON.stringify({
          birthDate: "1995-04-15",
          lifespan: 79,
          variation: "average",
        }),
      );
    });
    await page.goto("/life", { waitUntil: "domcontentloaded" });
    const dot = page.getByRole("button", {
      name: "Year 30, Week 27",
      exact: true,
    });
    await dot.tap();
    const sidebar = page.getByRole("complementary", { name: "Sidebar" });
    const preview = sidebar.getByRole("region", { name: "Week preview" });
    await expect(preview.getByText("Year 30, Week 27")).toBeVisible();
    await sidebar.getByRole("button", { name: "Dismiss sidebar" }).tap();
    await expect(sidebar).toHaveCount(0);
    const before = await dot.boundingBox();
    await page.getByRole("button", { name: "Zoom in" }).tap();
    await expect(page.getByText("200%", { exact: true })).toBeVisible();
    const after = await dot.boundingBox();
    if (!before || !after) throw new Error("Week is outside the grid");
    expect(
      Math.abs(before.x + before.width / 2 - after.x - after.width / 2),
    ).toBeLessThan(2);
    expect(
      Math.abs(before.y + before.height / 2 - after.y - after.height / 2),
    ).toBeLessThan(2);
    const grid = page.getByRole("region", { name: /Life visualization/ });
    const marker = grid.getByText("30", { exact: true });
    await expect(marker).toHaveAttribute("title", "Year 30");
    // Pan five pixels into the second column. Its remaining edge should be
    // covered and the third week should be a complete, tappable dot.
    await grid.evaluate((element) => {
      element.scrollLeft = 25;
    });
    const edgeHits = (week: number) =>
      page
        .getByRole("button", { name: `Year 30, Week ${week}`, exact: true })
        .evaluate((button) => {
          const rect = button.getBoundingClientRect();
          const y = rect.top + rect.height / 2;
          return [rect.left + 3, rect.right - 3].map((x) =>
            button.contains(document.elementFromPoint(x, y)),
          );
        });
    await expect.poll(() => edgeHits(2)).toEqual([false, false]);
    expect(await edgeHits(3)).toEqual([true, true]);
    const markerX = await marker.evaluate(
      (element) => element.getBoundingClientRect().right,
    );
    await grid.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    await expect(marker).toBeInViewport();
    for (const year of [25, 30, 35]) {
      const aligned = grid.getByText(String(year), { exact: true });
      expect(
        await aligned.evaluate(
          (element) => element.getBoundingClientRect().right,
        ),
      ).toBe(markerX);
    }
    await page.getByRole("button", { name: "Open sidebar" }).tap();
    await expect(preview.getByText("Year 30, Week 27")).toBeVisible();
    await expect(dot).toHaveAttribute("aria-keyshortcuts", "Enter");
    await preview.getByRole("button", { name: "Open week in calendar" }).tap();
    await expect(page).toHaveURL(/\/week\/\d{4}-\d{2}-\d{2}/);
  });
});
