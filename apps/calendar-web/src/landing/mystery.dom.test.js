import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HUMANS, wireMystery } from "@web/landing/mystery";
import { afterEach, beforeEach, expect, test } from "bun:test";

const html = await Bun.file(`${import.meta.dir}/index.html`).text();
const stage = html.slice(
  html.indexOf('<section class="win narrow" data-win="mystery"'),
  html.indexOf('<section class="win narrow" data-win="about"'),
);

function openWindow(name) {
  for (const win of document.querySelectorAll("[data-win]"))
    win.hidden = win.dataset.win !== name;
}

beforeEach(() => {
  document.body.innerHTML = stage;
  wireMystery(openWindow);
});

afterEach(() => {
  document.body.innerHTML = "";
});

test("the mystery box opens the slop app, which breaks and shows the humans", async () => {
  const user = userEvent.setup();
  openWindow("mystery");
  await user.click(screen.getByRole("button", { name: /slop\.app/ }));
  const slop = screen.getByRole("region", { name: "slop.app" });
  expect(slop.hidden).toBe(false);

  await user.click(
    within(slop).getByRole("button", { name: /Get started free/ }),
  );
  expect(within(slop).getByRole("status").textContent).toContain("TypeError");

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

test("the mystery box links to the quizzes", () => {
  openWindow("mystery");
  expect(
    screen.getByRole("link", { name: /Quizzes/ }).getAttribute("href"),
  ).toBe("/quiz");
});
