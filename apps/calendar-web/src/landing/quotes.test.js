import { QUOTE_INTERVAL_MS, startQuotes } from "@web/landing/quotes";
import { afterEach, expect, jest, test } from "bun:test";

const html = await Bun.file(new URL("./index.html", import.meta.url)).text();

function setup() {
  document.body.innerHTML = new DOMParser().parseFromString(
    html,
    "text/html",
  ).body.innerHTML;
  const root = document.querySelector(".quotes");
  return {
    root,
    shown: () => root.querySelector(".quote.is-active figcaption")?.textContent,
    dots: () => [...root.querySelectorAll(".quotes-dot")],
  };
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

test("shows one quote with a dot per quote, and moves on by itself", () => {
  jest.useFakeTimers();
  const { root, shown, dots } = setup();
  const stop = startQuotes(root);

  expect(dots()).toHaveLength(6);
  expect(root.querySelectorAll(".quote.is-active")).toHaveLength(1);
  expect(shown()).toBe("Reinaldo");
  expect(dots()[0].getAttribute("aria-current")).toBe("true");

  jest.advanceTimersByTime(QUOTE_INTERVAL_MS);
  expect(shown()).toBe("Michael");
  expect(dots()[1].getAttribute("aria-current")).toBe("true");
  expect(dots()[0].hasAttribute("aria-current")).toBe(false);
  stop();
});

test("wraps from the last quote to the first", () => {
  jest.useFakeTimers();
  const { root, shown, dots } = setup();
  const stop = startQuotes(root);

  dots()[5].click();
  expect(shown()).toBe("Spencer, Founding Engineer");
  jest.advanceTimersByTime(QUOTE_INTERVAL_MS);
  expect(shown()).toBe("Reinaldo");
  stop();
});

test("holds still while the pointer is over it", () => {
  jest.useFakeTimers();
  const { root, shown } = setup();
  const stop = startQuotes(root);

  root.dispatchEvent(new Event("pointerenter"));
  jest.advanceTimersByTime(QUOTE_INTERVAL_MS * 2);
  expect(shown()).toBe("Reinaldo");
  stop();
});

test("never moves by itself for reduced motion, but the dots still work", () => {
  jest.useFakeTimers();
  const { root, shown, dots } = setup();
  const stop = startQuotes(root, { reduceMotion: true });

  jest.advanceTimersByTime(QUOTE_INTERVAL_MS * 3);
  expect(shown()).toBe("Reinaldo");
  dots()[2].click();
  expect(shown()).toBe("Cris");
  stop();
});
