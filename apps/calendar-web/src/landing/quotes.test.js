import { QUOTE_INTERVAL_MS, startQuotes } from "@web/landing/quotes";
import { afterEach, expect, jest, mock, test } from "bun:test";

const html = await Bun.file(new URL("./index.html", import.meta.url)).text();

function setup() {
  document.body.innerHTML = new DOMParser().parseFromString(
    html,
    "text/html",
  ).body.innerHTML;
  const root = document.querySelector(".quotes");
  const track = root.querySelector(".quotes-track");
  track.scrollTo = mock(() => {});
  return { root, track, pause: root.querySelector("[data-quotes-pause]") };
}

afterEach(() => {
  jest.useRealTimers();
});

test("ships all six quotes with their attributions", () => {
  const { root } = setup();
  expect(
    [...root.querySelectorAll("figcaption")].map((name) => name.textContent),
  ).toEqual([
    "Reinaldo",
    "Michael",
    "Cris",
    "Amanda, Founder",
    "Shagun",
    "Spencer, Founding Engineer",
  ]);
});

test("moves on by itself, and stays put once paused", () => {
  jest.useFakeTimers();
  const { root, track, pause } = setup();
  const stop = startQuotes(root);

  expect(root.querySelector("[data-quotes-controls]").hidden).toBe(false);
  jest.advanceTimersByTime(QUOTE_INTERVAL_MS);
  expect(track.scrollTo).toHaveBeenCalledTimes(1);

  pause.click();
  expect(pause.textContent).toBe("Play");
  expect(track.getAttribute("aria-live")).toBe("polite");
  jest.advanceTimersByTime(QUOTE_INTERVAL_MS * 3);
  expect(track.scrollTo).toHaveBeenCalledTimes(1);
  stop();
});

test("holds still while the pointer is over it", () => {
  jest.useFakeTimers();
  const { root, track } = setup();
  const stop = startQuotes(root);

  root.dispatchEvent(new Event("pointerenter"));
  jest.advanceTimersByTime(QUOTE_INTERVAL_MS * 2);
  expect(track.scrollTo).not.toHaveBeenCalled();
  stop();
});

test("never moves by itself for reduced motion", () => {
  jest.useFakeTimers();
  const { root, track, pause } = setup();
  const stop = startQuotes(root, { reduceMotion: true });

  jest.advanceTimersByTime(QUOTE_INTERVAL_MS * 3);
  expect(track.scrollTo).not.toHaveBeenCalled();
  expect(pause.textContent).toBe("Play");
  stop();
});
