import {
  describeDraft,
  moveDraft,
  type PracticeDraft,
  parsePracticeTime,
} from "@web/landing/calendar-product/practice-week";

type Arrow = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";
type Step = "draft" | "nudge" | "move" | "save";

const ARROWS = new Set<string>([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);
/** The practice week starts on Tuesday, so "tomorrow" is always on screen. */
const FIRST_DAY = 1;

const STATUS = {
  unreadable: "Try a time like 11a or 2:30p",
  outside: "This practice week runs from 9 AM to 5 PM",
  noDraft: "Type a time first, like 11a",
  cleared: "Draft cleared",
  allDone: "Your real week works the same way.",
} as const;

/**
 * The practice week on /calendar: type a time, nudge the draft with Shift and
 * the arrow keys, press Enter to save. The buttons do the same for touch.
 */
export function wirePracticeWeek(root: HTMLElement): void {
  const input = root.querySelector<HTMLInputElement>(".cal-play-input");
  const grid = root.querySelector<HTMLElement>(".cal-play-events");
  const status = root.querySelector<HTMLElement>(".cal-play-status");
  if (!input || !grid || !status) return;

  let draft: PracticeDraft | undefined;
  const done = new Set<Step>();
  const draftEl = document.createElement("span");
  draftEl.className = "cal-play-event is-draft";
  draftEl.hidden = true;
  grid.append(draftEl);

  const say = (message: string) => {
    status.textContent = message;
  };

  const complete = (step: Step) => {
    done.add(step);
    root.querySelector(`.cal-play-step-${step}`)?.classList.add("is-done");
  };

  const paint = () => {
    if (!draft) {
      draftEl.hidden = true;
      return;
    }
    draftEl.hidden = false;
    draftEl.style.setProperty("--day", String(draft.day));
    draftEl.style.setProperty("--start", String(draft.start));
    draftEl.textContent = describeDraft(draft).split(" ").slice(1).join(" ");
  };

  const create = (text: string) => {
    const parsed = parsePracticeTime(text);
    if (!parsed.ok) {
      say(STATUS[parsed.reason]);
      return;
    }
    draft = { day: draft?.day ?? FIRST_DAY, start: parsed.start };
    input.value = "";
    complete("draft");
    paint();
    say(`Draft: ${describeDraft(draft)}`);
  };

  const move = (key: Arrow) => {
    if (!draft) {
      say(STATUS.noDraft);
      input.focus();
      return;
    }
    draft = moveDraft(draft, key);
    complete(key === "ArrowUp" || key === "ArrowDown" ? "nudge" : "move");
    paint();
    say(`Draft: ${describeDraft(draft)}`);
  };

  const save = () => {
    if (!draft) {
      say(STATUS.noDraft);
      input.focus();
      return;
    }
    const saved = draftEl.cloneNode(true) as HTMLElement;
    saved.classList.replace("is-draft", "is-saved");
    grid.append(saved);
    const when = describeDraft(draft);
    draft = undefined;
    complete("save");
    paint();
    say(
      done.size === 4 ? `Saved: ${when}. ${STATUS.allDone}` : `Saved: ${when}`,
    );
  };

  const clear = () => {
    if (!draft) return;
    draft = undefined;
    paint();
    say(STATUS.cleared);
  };

  root.addEventListener("keydown", (event) => {
    if (event.shiftKey && ARROWS.has(event.key)) {
      // Leave text selection alone while a time is being typed.
      if (event.target === input && input.value) return;
      event.preventDefault();
      move(event.key as Arrow);
      return;
    }
    if (event.key === "Escape") {
      clear();
      return;
    }
    if (event.key === "Enter" && event.target === input) {
      event.preventDefault();
      if (input.value.trim()) create(input.value);
      else save();
    }
  });

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>(
      "button[value]",
    );
    if (!button) return;
    if (button.value === "save") save();
    else if (button.value === "clear") clear();
    else if (ARROWS.has(button.value)) move(button.value as Arrow);
  });
}

/**
 * Scroll reveals and parallax, as on /meet. Does nothing when the visitor
 * prefers reduced motion, so the page stays still and fully shown.
 */
export function wireCalendarMotion(root: HTMLElement): void {
  if (typeof window.matchMedia !== "function") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (typeof IntersectionObserver === "undefined") return;

  // What is already on screen stays put; only what scrolls in animates.
  const pending = [
    ...root.querySelectorAll<HTMLElement>(".cal-reveal, .cal-stagger"),
  ].filter((element) => {
    const onScreen = element.getBoundingClientRect().top < window.innerHeight;
    if (onScreen) element.classList.add("is-shown");
    return !onScreen;
  });
  root.classList.add("cal-motion");

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-shown");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -12% 0px" },
  );
  for (const element of pending) observer.observe(element);

  let frame = 0;
  const paintScroll = () => {
    frame = 0;
    root.style.setProperty(
      "--cal-scroll",
      String(Math.min(window.scrollY, 1600)),
    );
  };
  paintScroll();
  window.addEventListener(
    "scroll",
    () => {
      if (!frame) frame = requestAnimationFrame(paintScroll);
    },
    { passive: true },
  );
  if (window.matchMedia("(pointer: fine)").matches) {
    window.addEventListener(
      "pointermove",
      (event) => {
        const x = (event.clientX / window.innerWidth) * 2 - 1;
        const y = (event.clientY / window.innerHeight) * 2 - 1;
        root.style.setProperty("--cal-px", x.toFixed(3));
        root.style.setProperty("--cal-py", y.toFixed(3));
      },
      { passive: true },
    );
  }
}

const page = document.querySelector<HTMLElement>(".cal-page");
const play = document.querySelector<HTMLElement>(".cal-play");
if (page) wireCalendarMotion(page);
if (play) {
  wirePracticeWeek(play);
  // "Try the keys here" lands with the cursor in the practice week, ready to
  // type. Phones skip it so the on-screen keyboard doesn't jump up.
  const input = play.querySelector<HTMLInputElement>(".cal-play-input");
  const finePointer = window.matchMedia?.("(pointer: fine)").matches;
  for (const link of document.querySelectorAll('a[href="#try"]')) {
    link.addEventListener("click", () => {
      if (finePointer) input?.focus({ preventScroll: true });
    });
  }
}
