import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_LIFESPAN, WEEKS_PER_ROW } from "@core/life/life-math";
import {
  countdown,
  HUMANS,
  LIFE_WEEKS_PER_ROW,
  LIFE_YEARS,
  MYSTERIES,
  mysteryFromUrl,
  mysteryLink,
  nextClockChange,
  nextMystery,
  nextSpringForward,
  QUESTIONS,
  SLOP_TASKS,
  TRIVIA,
  weeksLived,
  wireMystery,
} from "@web/landing/mystery";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";

const html = await Bun.file(`${import.meta.dir}/index.html`).text();
const stage = html.slice(
  html.indexOf('<section class="win" data-win="slop"'),
  html.indexOf('<section class="win narrow" data-win="about"'),
);

beforeEach(() => {
  document.body.innerHTML = stage;
  wireMystery();
  for (const win of document.querySelectorAll("[data-win]")) win.hidden = false;
});

afterEach(() => {
  document.body.innerHTML = "";
});

test("the mystery box opens slop.app first, then every other mystery before repeating", () => {
  expect(nextMystery()).toBe("slop");
  const round = new Set();
  for (let i = 0; i < MYSTERIES.length - 1; i++) round.add(nextMystery());
  expect([...round].sort()).toEqual(
    MYSTERIES.filter((name) => name !== "slop").sort(),
  );
  let last = [...round].at(-1);
  for (let i = 0; i < 8; i++) {
    const next = nextMystery();
    expect(next).not.toBe(last);
    last = next;
  }
});

test("each mystery has its own link and a button that copies it", async () => {
  expect(mysteryFromUrl("?mystery=missing-hour")).toBe("missing-hour");
  expect(mysteryFromUrl("?mystery=nope")).toBeNull();
  expect(mysteryFromUrl("")).toBeNull();
  expect(mysteryLink("life", "https://example.com")).toBe(
    "https://example.com/?mystery=life",
  );
  // user-event puts its own clipboard in place for each setup.
  const user = userEvent.setup();
  const writeText = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  try {
    const life = screen.getByRole("region", { name: "Life in weeks" });
    await user.click(
      within(life).getByRole("button", { name: "Copy link to this mystery" }),
    );
    expect(writeText).toHaveBeenCalledWith(mysteryLink("life"));
    expect(within(life).getByText(/Copied/)).toBeTruthy();
  } finally {
    writeText.mockRestore();
  }
});

test("the missing hour won't book 2:30 AM and counts down to the next clock change", async () => {
  const user = userEvent.setup();
  const hour = screen.getByRole("region", { name: "The missing hour" });
  await user.click(within(hour).getByRole("button", { name: "2:30 AM" }));
  await waitFor(() =>
    expect(within(hour).getByRole("status").textContent).toContain(
      "doesn't exist",
    ),
  );
  expect(within(hour).getByText(/whole hour from 2:00 to 3:00/)).toBeTruthy();
  expect(within(hour).getByText(/^\d+d \d\dh \d\dm \d\ds$/)).toBeTruthy();
});

test("the missing hour finds the next clock change, here or in the US", () => {
  const tz = process.env.TZ;
  try {
    process.env.TZ = "Etc/UTC";
    expect(nextClockChange(new Date("2026-12-28T12:00:00Z"))).toEqual({
      at: new Date("2027-03-14T07:00:00Z"),
      forward: true,
      local: false,
    });
    expect(nextClockChange(new Date("2027-06-01T12:00:00Z"))).toEqual({
      at: new Date("2027-11-07T06:00:00Z"),
      forward: false,
      local: false,
    });
    process.env.TZ = "America/Chicago";
    expect(nextClockChange(new Date("2026-12-28T12:00:00Z"))).toEqual({
      at: new Date("2027-03-14T08:00:00Z"),
      forward: true,
      local: true,
    });
    expect(nextClockChange(new Date("2027-06-01T12:00:00Z"))).toEqual({
      at: new Date("2027-11-07T07:00:00Z"),
      forward: false,
      local: true,
    });
    process.env.TZ = "Europe/London";
    expect(nextClockChange(new Date("2026-12-28T12:00:00Z")).at).toEqual(
      new Date("2027-03-28T01:00:00Z"),
    );
    expect(nextSpringForward(new Date(2026, 11, 28)).getDate()).toBe(14);
    expect(nextSpringForward(new Date(2027, 3, 1)).getFullYear()).toBe(2028);
  } finally {
    process.env.TZ = tz;
  }
  expect(countdown(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000)).toBe(
    "2d 03h 04m 05s",
  );
});

test("life in weeks counts the weeks since a birthday", async () => {
  expect(weeksLived(new Date(2000, 0, 1), new Date(2000, 0, 15))).toBe(2);
  const user = userEvent.setup();
  const life = screen.getByRole("region", { name: "Life in weeks" });
  await user.type(within(life).getByLabelText("Your birthday"), "1990-06-15");
  await user.click(within(life).getByRole("button", { name: /Show my weeks/ }));
  expect(within(life).getByRole("status").textContent).toContain(
    `in a ${LIFE_YEARS}-year life`,
  );
});

/**
 * The mystery box is static HTML and a static script, so it cannot import
 * WEEKS_PER_ROW / DEFAULT_LIFESPAN the way LifeGrid and the reflection
 * email do. These assertions are the seam: changing the Life view's grid
 * without this demo would leave a 52x79 toy next to a product that is not.
 */
test("life in weeks uses the Life view's grid", () => {
  const cell = 7;
  expect(LIFE_YEARS).toBe(DEFAULT_LIFESPAN);
  expect(LIFE_WEEKS_PER_ROW).toBe(WEEKS_PER_ROW);
  expect(html).toContain(`${DEFAULT_LIFESPAN}-year life`);
  expect(html).toContain(
    `width="${WEEKS_PER_ROW * cell}" height="${DEFAULT_LIFESPAN * cell}"`,
  );
});

test("time trivia scores a perfect run", async () => {
  const user = userEvent.setup();
  const trivia = screen.getByRole("region", { name: "Time trivia" });
  await user.click(within(trivia).getByRole("button", { name: /Start/ }));
  for (const [, options, answer] of TRIVIA) {
    await user.click(
      within(trivia).getByRole("button", { name: options[answer] }),
    );
    await user.click(
      within(trivia).getByRole("button", { name: /Next|See my score/ }),
    );
  }
  expect(
    within(trivia).getByRole("heading", {
      name: `${TRIVIA.length} of ${TRIVIA.length}`,
    }),
  ).toBeTruthy();
});

test("slop.app's tasks won't stay done, its AI adds busywork, and it shows the humans", async () => {
  const user = userEvent.setup();
  const slop = screen.getByRole("region", { name: "slop.app" });

  const first = within(slop).getByRole("checkbox", { name: SLOP_TASKS[0] });
  await user.click(first);
  await waitFor(() => expect(first.checked).toBe(false));
  expect(within(slop).getByRole("status").textContent).toContain(
    "Failed to sync",
  );

  await user.click(
    within(slop).getByRole("button", { name: /Generate with AI/ }),
  );
  expect(within(slop).getAllByRole("checkbox")).toHaveLength(
    SLOP_TASKS.length + 1,
  );

  await user.click(
    within(slop).getByRole("button", { name: /Chat with Synergy/ }),
  );
  await user.type(
    within(slop).getByRole("textbox", { name: "Message Synergy" }),
    "move my 3pm{Enter}",
  );
  await waitFor(() =>
    expect(within(slop).getByText(/February 30th/)).toBeTruthy(),
  );

  expect(within(slop).getAllByRole("img")).toHaveLength(HUMANS.length);
  expect(within(slop).getByText(/human contributors/).textContent).toContain(
    "5,348 commits",
  );
});

test("the productivity quiz runs in its own window to a result", async () => {
  const user = userEvent.setup();
  const quiz = screen.getByRole("region", { name: "Productivity quiz" });
  await user.click(
    within(quiz).getByRole("button", { name: /Find my archetype/ }),
  );
  for (const [, archetype] of QUESTIONS)
    await user.click(
      within(quiz).getByRole("button", {
        name: archetype === "Sprinter" ? /^Yes/ : /^No/,
      }),
    );
  expect(
    within(quiz).getByRole("heading", { name: "You're a Sprinter!" }),
  ).toBeTruthy();
});

function stubFeed(ids) {
  return spyOn(globalThis, "fetch").mockImplementation(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({ enabled: true, posts: ids.map((id) => ({ id })) }),
      ),
    ),
  );
}

test("live posts load X's embeds only once the window opens, and skip deleted posts", async () => {
  const fetcher = stubFeed(["42", "41"]);
  const loadWidgets = mock(() =>
    Promise.resolve({
      widgets: {
        createTweet: (id, item) => {
          if (id === "41") return Promise.resolve(undefined);
          const post = document.createElement("p");
          post.textContent = `embedded ${id}`;
          item.append(post);
          return Promise.resolve(post);
        },
      },
    }),
  );
  try {
    document.body.innerHTML = stage;
    const before = MYSTERIES.length;
    wireMystery("/api", loadWidgets);
    await waitFor(() => expect(MYSTERIES.length).toBe(before + 1));
    expect(fetcher.mock.calls[0][0]).toBe("/api/public/x-mentions");
    expect(MYSTERIES).toContain("posts");
    expect(loadWidgets).not.toHaveBeenCalled();

    for (const win of document.querySelectorAll("[data-win]"))
      win.hidden = false;
    const posts = screen.getByRole("region", { name: "Live from X" });
    await waitFor(() =>
      expect(within(posts).getByText("embedded 42")).toBeTruthy(),
    );
    await waitFor(() =>
      expect(within(posts).getAllByRole("listitem")).toHaveLength(1),
    );
    expect(within(posts).queryByRole("link", { name: /View on X/ })).toBeNull();
  } finally {
    fetcher.mockRestore();
  }
});

test("live posts fall back to links when X's embeds are blocked", async () => {
  const fetcher = stubFeed(["42"]);
  try {
    document.body.innerHTML = stage;
    wireMystery("/api", () => Promise.reject(new Error("blocked")));
    for (const win of document.querySelectorAll("[data-win]"))
      win.hidden = false;
    const posts = screen.getByRole("region", { name: "Live from X" });
    const link = await within(posts).findByRole("link", { name: /View on X/ });
    expect(link.getAttribute("href")).toBe("https://x.com/i/web/status/42");
  } finally {
    fetcher.mockRestore();
  }
});
