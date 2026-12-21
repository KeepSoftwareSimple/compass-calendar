import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  wirePracticeWeek,
  wireReflectSlides,
} from "@web/landing/calendar-product/calendar-product.dom";
import { afterEach, describe, expect, it } from "bun:test";

let stop: (() => void) | undefined;

async function renderPage() {
  const html = await Bun.file(`${import.meta.dir}/../calendar.html`).text();
  const page = new DOMParser().parseFromString(html, "text/html");
  for (const script of Array.from(page.getElementsByTagName("script")))
    script.remove();
  document.body.innerHTML = page.body.innerHTML;
}

async function renderPracticeWeek() {
  await renderPage();
  stop = wirePracticeWeek(
    screen.getByRole("region", {
      name: "Try adding an event with the keyboard",
    }),
  );
}

describe("/calendar practice week", () => {
  afterEach(() => {
    stop?.();
    stop = undefined;
    document.body.innerHTML = "";
  });

  it("has no text box to click before typing", async () => {
    await renderPracticeWeek();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("drafts, nudges, moves and saves an event from the keyboard without a click", async () => {
    await renderPracticeWeek();
    const user = userEvent.setup();

    await user.keyboard("11a{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent("Draft: Tue 11:00 AM");

    await user.keyboard("{Shift>}{ArrowDown}{ArrowRight}{/Shift}");
    expect(screen.getByRole("status")).toHaveTextContent("Draft: Wed 11:15 AM");

    await user.keyboard("{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Saved: Wed 11:15 AM. Your real week works the same way.",
    );
  });

  it("shows it is listening and lets Backspace fix a typo", async () => {
    await renderPracticeWeek();
    const user = userEvent.setup();
    expect(screen.getByText("Listening for your keys")).toBeInTheDocument();

    await user.keyboard("11p{Backspace}a{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent("Draft: Tue 11:00 AM");
  });

  it("lets touch visitors draft and move with buttons", async () => {
    await renderPracticeWeek();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Next day" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Type a time first, like 11a",
    );

    await user.click(screen.getByRole("button", { name: "Draft at 11 AM" }));
    await user.click(screen.getByRole("button", { name: "15 minutes later" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved: Tue 11:15 AM");
  });

  it("lights up the on-screen keys while the visitor holds them", async () => {
    await renderPracticeWeek();
    const user = userEvent.setup();
    const later = screen.getByRole("button", { name: "15 minutes later" });

    await user.keyboard("{Shift>}{ArrowDown>}");
    expect(later).toHaveClass("is-lit");

    await user.keyboard("{/ArrowDown}{/Shift}");
    expect(later).not.toHaveClass("is-lit");
  });

  it("says when a time is outside the practice week", async () => {
    await renderPracticeWeek();
    const user = userEvent.setup();

    await user.keyboard("7a{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent(
      "This practice week runs from 9 AM to 5 PM",
    );
  });
});

describe("/calendar look back previews", () => {
  afterEach(() => {
    stop?.();
    stop = undefined;
    document.body.innerHTML = "";
  });

  it("switches between Life view and the sample email", async () => {
    await renderPage();
    const lifeImage = screen.getByRole("img", { name: /grid of dots/ });
    const life = lifeImage.closest(".cal-slide");
    const email = screen
      .getByText("Your weekly review (51)")
      .closest(".cal-slide");
    if (!life || !email) throw new Error("missing Look back slides");
    const show = life.closest<HTMLElement>(".cal-reflect-show");
    if (!show) throw new Error("missing Look back previews");
    stop = wireReflectSlides(show);
    const user = userEvent.setup();

    expect(life).toHaveClass("is-active");
    expect(email).toHaveAttribute("aria-hidden", "true");

    await user.click(screen.getByRole("button", { name: "Sunday email" }));
    expect(email).toHaveClass("is-active");
    expect(email).not.toHaveAttribute("aria-hidden");
    expect(life).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByRole("button", { name: "Sunday email" }),
    ).toHaveAttribute("aria-pressed", "true");
  });
});

describe("/calendar page sections", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows Google, Microsoft and iCloud accounts together", async () => {
    await renderPage();
    const region = screen.getByRole("region", {
      name: "Every calendar account in one week",
    });
    for (const name of [
      "Google Calendar",
      "Microsoft Outlook",
      "iCloud Calendar",
    ]) {
      expect(region).toHaveTextContent(name);
    }
  });

  it("introduces the founder with a photo", async () => {
    await renderPage();
    expect(
      screen.getByRole("complementary", { name: "Made by a calendar fanatic" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Tyler Dane" })).toBeInTheDocument();
  });
});
