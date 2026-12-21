// The homepage testimonials: one card at a time, with a dot for each card.
// It moves on by itself, holds still under the pointer or while a dot has
// focus, and never moves by itself for anyone who prefers reduced motion.
export const QUOTE_INTERVAL_MS = 6000;

const SWIPE_PX = 40;

export function startQuotes(root, { reduceMotion = false } = {}) {
  const cards = [...root.querySelectorAll(".quote")];
  const dots = root.querySelector("[data-quotes-dots]");
  if (cards.length < 2) return () => {};

  let current = 0;
  let held = false;
  const buttons = cards.map((_, index) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "quotes-dot";
    dot.setAttribute("aria-label", `Quote ${index + 1} of ${cards.length}`);
    dot.addEventListener("click", () => {
      show(index);
      restart();
    });
    return dot;
  });
  dots.replaceChildren(...buttons);

  function show(index) {
    current = (index + cards.length) % cards.length;
    cards.forEach((card, i) => {
      const active = i === current;
      card.classList.toggle("is-active", active);
      card.toggleAttribute("inert", !active);
      card.setAttribute("aria-hidden", String(!active));
    });
    buttons.forEach((dot, i) => {
      if (i === current) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
  }

  let timer;
  function restart() {
    clearInterval(timer);
    if (reduceMotion) return;
    timer = setInterval(() => {
      if (!held && !document.hidden) show(current + 1);
    }, QUOTE_INTERVAL_MS);
  }

  root.addEventListener("pointerenter", () => {
    held = true;
  });
  root.addEventListener("pointerleave", () => {
    held = false;
  });
  root.addEventListener("focusin", () => {
    held = true;
  });
  root.addEventListener("focusout", (event) => {
    if (!root.contains(event.relatedTarget)) held = false;
  });

  // A sideways swipe on a phone moves one card, like any carousel.
  let startX;
  root.addEventListener(
    "touchstart",
    (event) => {
      startX = event.touches[0]?.clientX;
    },
    { passive: true },
  );
  root.addEventListener("touchend", (event) => {
    const endX = event.changedTouches[0]?.clientX;
    if (startX === undefined || endX === undefined) return;
    const moved = endX - startX;
    startX = undefined;
    if (Math.abs(moved) < SWIPE_PX) return;
    show(current + (moved < 0 ? 1 : -1));
    restart();
  });

  root.classList.add("is-carousel");
  dots.hidden = false;
  show(0);
  restart();
  return () => clearInterval(timer);
}

const root =
  typeof document !== "undefined" && document.querySelector(".quotes");
if (root) {
  startQuotes(root, {
    reduceMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
}
