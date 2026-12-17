import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { wirePracticeWeek } from "@web/landing/calendar-product/calendar-product.dom";
import { afterEach, describe, expect, it } from "bun:test";

async function renderPracticeWeek() {
  const html = await Bun.file(`${import.meta.dir}/../calendar.html`).text();
  const page = new DOMParser().parseFromString(html, "text/html");
  for (const script of Array.from(page.getElementsByTagName("script")))
    script.remove();
  document.body.innerHTML = page.body.innerHTML;
  wirePracticeWeek(
    screen.getByRole("region", {
      name: "Try adding an event with the keyboard",
    }),
  );
}

describe("/calendar practice week", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("drafts, nudges, moves and saves an event from the keyboard", async () => {
    await renderPracticeWeek();
    const user = userEvent.setup();
    const input = screen.getByRole("textbox", {
      name: "Type a time for a new event",
    });

    await user.type(input, "11a{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent("Draft: Tue 11:00 AM");

    await user.keyboard("{Shift>}{ArrowDown}{ArrowRight}{/Shift}");
    expect(screen.getByRole("status")).toHaveTextContent("Draft: Wed 11:15 AM");

    await user.keyboard("{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Saved: Wed 11:15 AM. Your real week works the same way.",
    );
  });

  it("lets touch visitors move the draft with buttons", async () => {
    await renderPracticeWeek();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Next day" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Type a time first, like 11a",
    );

    await user.type(
      screen.getByRole("textbox", { name: "Type a time for a new event" }),
      "2p{Enter}",
    );
    await user.click(screen.getByRole("button", { name: "15 minutes later" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved: Tue 2:15 PM");
  });

  it("says when a time is outside the practice week", async () => {
    await renderPracticeWeek();
    const user = userEvent.setup();

    await user.type(
      screen.getByRole("textbox", { name: "Type a time for a new event" }),
      "7a{Enter}",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "This practice week runs from 9 AM to 5 PM",
    );
  });
});
