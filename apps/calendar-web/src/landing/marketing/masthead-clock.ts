/** "Wed Dec 16 4:59 PM", like the homepage menubar clock. */
function formatClock(now: Date): string {
  const day = now.toLocaleDateString("en-US", { weekday: "short" });
  const date = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const time = now.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${day} ${date} ${time}`;
}

/** Fills the masthead clock and redraws it on each minute. Returns a stop. */
export function startMastheadClock(el: HTMLElement): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = () => {
    el.textContent = formatClock(new Date());
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
  };
  tick();
  return () => clearTimeout(timer);
}
