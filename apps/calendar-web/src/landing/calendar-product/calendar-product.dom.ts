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

/** Keys that can be part of a typed time, like 11a, 1130 or 2:30pm. */
const TIME_KEY = /^[0-9:apm]$/i;
const MAX_TYPED = 8;
const HINT = "11a";

const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

const isControl = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && ["A", "BUTTON"].includes(target.tagName);

/**
 * The practice week on /calendar listens to the keyboard while it is on
 * screen, so visitors can type 11a without clicking anything first. Shift and
 * the arrow keys nudge the draft, Enter saves it. The buttons do the same for
 * touch. Returns a function that stops listening.
 */
export function wirePracticeWeek(root: HTMLElement): () => void {
  const grid = root.querySelector<HTMLElement>(".cal-play-events");
  const status = root.querySelector<HTMLElement>(".cal-play-status");
  const listen = root.querySelector<HTMLElement>(".cal-play-listen");
  const typedEl = root.querySelector<HTMLElement>(".cal-listen-typed");
  if (!grid || !status) return () => {};

  let draft: PracticeDraft | undefined;
  let typed = "";
  // Until the observer reports, go by where the practice week is right now.
  const box = root.getBoundingClientRect();
  let inView = box.top < window.innerHeight && box.bottom >= 0;
  const done = new Set<Step>();
  const draftEl = document.createElement("span");
  draftEl.className = "cal-play-event is-draft";
  draftEl.hidden = true;
  grid.append(draftEl);

  const say = (message: string) => {
    status.textContent = message;
  };

  const showTyped = () => {
    if (!typedEl) return;
    const shown = typed || (done.has("draft") ? "" : HINT);
    typedEl.replaceChildren(
      ...[...shown].map((char) => {
        const key = document.createElement("kbd");
        key.className = "cal-key cal-key-sm";
        key.textContent = char;
        return key;
      }),
    );
    typedEl.classList.toggle("is-hint", !typed);
    listen?.classList.remove("is-pressed");
    if (typed) {
      // Restart the little press animation on every key.
      void listen?.offsetWidth;
      listen?.classList.add("is-pressed");
    }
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
    typed = "";
    const parsed = parsePracticeTime(text);
    if (!parsed.ok) {
      say(STATUS[parsed.reason]);
      showTyped();
      return;
    }
    draft = { day: draft?.day ?? FIRST_DAY, start: parsed.start };
    complete("draft");
    paint();
    showTyped();
    say(`Draft: ${describeDraft(draft)}`);
  };

  const move = (key: Arrow) => {
    if (!draft) {
      say(STATUS.noDraft);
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
    if (typed) {
      typed = "";
      showTyped();
      return;
    }
    if (!draft) return;
    draft = undefined;
    paint();
    say(STATUS.cleared);
  };

  const onKey = (event: KeyboardEvent) => {
    if (!inView || event.defaultPrevented || isEditable(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.shiftKey && ARROWS.has(event.key)) {
      event.preventDefault();
      move(event.key as Arrow);
      return;
    }
    if (event.key === "Escape") {
      clear();
      return;
    }
    if (event.key === "Backspace" && typed) {
      event.preventDefault();
      typed = typed.slice(0, -1);
      showTyped();
      return;
    }
    if (event.key === "Enter") {
      // A focused button or link already handles its own Enter.
      if (isControl(event.target)) return;
      event.preventDefault();
      if (typed) create(typed);
      else save();
      return;
    }
    if (TIME_KEY.test(event.key) && typed.length < MAX_TYPED) {
      typed += event.key.toLowerCase();
      showTyped();
    }
  };

  const doc = root.ownerDocument;
  doc.addEventListener("keydown", onKey);

  listen?.classList.toggle("is-listening", inView);
  let observer: IntersectionObserver | undefined;
  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) inView = entry.isIntersecting;
      listen?.classList.toggle("is-listening", inView);
    });
    observer.observe(root);
  }

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>(
      "button[value]",
    );
    if (!button) return;
    if (button.value === "save") save();
    else if (button.value === "clear") clear();
    else if (button.value === HINT) create(HINT);
    else if (ARROWS.has(button.value)) move(button.value as Arrow);
  });

  showTyped();
  return () => {
    doc.removeEventListener("keydown", onKey);
    observer?.disconnect();
  };
}

/**
 * The Look back previews: Life view and a sample Sunday email take turns.
 * Picking one with its button stops the rotation; so does reduced motion.
 */
export function wireReflectSlides(root: HTMLElement): () => void {
  const slides = [...root.querySelectorAll<HTMLElement>(".cal-slide")];
  const tabs = [...root.querySelectorAll<HTMLButtonElement>(".cal-slide-tab")];
  if (slides.length < 2 || tabs.length !== slides.length) return () => {};

  let current = 0;
  const show = (index: number) => {
    current = index;
    slides.forEach((slide, i) => {
      slide.classList.toggle("is-active", i === index);
      if (i === index) slide.removeAttribute("aria-hidden");
      else slide.setAttribute("aria-hidden", "true");
    });
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-pressed", String(i === index));
    });
  };

  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = undefined;
  };
  const reduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = () => {
    if (reduced || timer) return;
    timer = setInterval(() => show((current + 1) % slides.length), 6000);
  };

  let picked = false;
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => {
      picked = true;
      stop();
      show(i);
    });
  });
  root.addEventListener("pointerenter", stop);
  root.addEventListener("pointerleave", () => {
    if (!picked) start();
  });
  root.addEventListener("focusin", stop);

  show(0);
  start();
  return stop;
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
const reflect = document.querySelector<HTMLElement>(".cal-reflect-show");
if (page) wireCalendarMotion(page);
if (play) wirePracticeWeek(play);
if (reflect) wireReflectSlides(reflect);
