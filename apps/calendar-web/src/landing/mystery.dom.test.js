import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  HUMANS,
  MYSTERIES,
  nextMystery,
  SLOP_TASKS,
  wireMystery,
} from "@web/landing/mystery";
import { afterEach, beforeEach, expect, test } from "bun:test";

const html = await Bun.file(`${import.meta.dir}/index.html`).text();
const stage = html.slice(
  html.indexOf('<section class="win" data-win="slop"'),
  html.indexOf('<section class="win narrow" data-win="about"'),
);

beforeEach(() => {
  document.body.innerHTML = stage;
  wireMystery();
  document.querySelector('[data-win="slop"]').hidden = false;
});

afterEach(() => {
  document.body.innerHTML = "";
});

test("the mystery box opens slop.app first, then a different mystery each time", () => {
  expect(nextMystery()).toBe("slop");
  let last = "slop";
  for (let i = 0; i < 4; i++) {
    const next = nextMystery();
    expect(MYSTERIES).toContain(next);
    expect(next).not.toBe(last);
    last = next;
  }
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
