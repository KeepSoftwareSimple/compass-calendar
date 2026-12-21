// The homepage testimonials: a row of cards that moves one card at a time.
// It holds still under the pointer, while anything in it has focus, once the
// visitor swipes it, and for anyone who prefers reduced motion.
export const QUOTE_INTERVAL_MS = 6000;

export function startQuotes(root, { reduceMotion = false } = {}) {
  const track = root.querySelector(".quotes-track");
  const controls = root.querySelector("[data-quotes-controls]");
  const pause = root.querySelector("[data-quotes-pause]");
  const cards = [...track.children];
  if (cards.length < 2) return () => {};

  let stopped = reduceMotion;
  let held = false;
  const behavior = reduceMotion ? "auto" : "smooth";
  const step = () => cards[1].offsetLeft - cards[0].offsetLeft || 1;
  const current = () => Math.round(track.scrollLeft / step());
  const atEnd = () =>
    track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;

  function show(index) {
    const last = cards.length - 1;
    const next =
      index < 0
        ? last
        : index > last || (index > current() && atEnd())
          ? 0
          : index;
    track.scrollTo({ left: next * step(), behavior });
  }

  function sync() {
    pause.textContent = stopped ? "Play" : "Pause";
    pause.setAttribute(
      "aria-label",
      stopped ? "Play the quotes" : "Pause the quotes",
    );
    // Announce a card only when the visitor moved it, not on every rotation.
    track.setAttribute("aria-live", stopped ? "polite" : "off");
  }

  function stop() {
    stopped = true;
    sync();
  }

  const timer = setInterval(() => {
    if (!stopped && !held && !document.hidden) show(current() + 1);
  }, QUOTE_INTERVAL_MS);

  pause.addEventListener("click", () => {
    stopped = !stopped;
    sync();
  });
  root.querySelector("[data-quotes-prev]").addEventListener("click", () => {
    stop();
    show(current() - 1);
  });
  root.querySelector("[data-quotes-next]").addEventListener("click", () => {
    stop();
    show(current() + 1);
  });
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
  track.addEventListener("touchstart", stop, { passive: true });

  controls.hidden = false;
  sync();
  return () => clearInterval(timer);
}

const root =
  typeof document !== "undefined" && document.querySelector(".quotes");
if (root) {
  startQuotes(root, {
    reduceMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
}
