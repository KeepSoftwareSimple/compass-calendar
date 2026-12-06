// The browser demo only accepts its own commands. No command executes on a server.
(() => {
  const params = new URLSearchParams(window.location.search);
  for (const link of document.querySelectorAll("[data-calendar-link]")) {
    const url = new URL(link.href);
    for (const [key, value] of params) {
      if (key.startsWith("utm_")) url.searchParams.set(key, value);
    }
    link.href = url.href;
  }

  const form = document.getElementById("prompt");
  const input = document.getElementById("command");
  const transcript = document.getElementById("transcript");
  const weekDraft = document.getElementById("week-draft");
  const example = document.getElementById("try-shortcut");
  const hint = document.getElementById("shell-hint");
  const draftTime = document.getElementById("week-draft-time");
  const weekBackdrop = document.querySelector(".week-backdrop");
  const tryArea = document.querySelector(".try-area");
  const footer = document.querySelector(".site-footer");
  const draftActions = document.getElementById("draft-actions");
  const draftHint = document.getElementById("draft-hint");
  const progress = document.getElementById("demo-progress");
  const counter = document.getElementById("demo-count");
  const milestones = [...progress.querySelectorAll("li")];
  const controls = [...draftActions.querySelectorAll("[data-draft-key]")];
  const replay = document.getElementById("replay-demo");
  const openCalendar = document.getElementById("open-calendar");
  const landingColumn = document.getElementById("week-success-column");
  const landingMark = document.getElementById("week-success-mark");
  const reminder = document.getElementById("desktop-reminder");
  const reminderSummary = reminder.querySelector("summary");
  const tourButton = document.getElementById("tour-next");
  const tourLabel = document.getElementById("tour-label");
  const tourKeys = document.getElementById("tour-keys");
  for (const label of document.querySelectorAll("[data-alt-label]")) {
    label.textContent = /Mac/.test(navigator.platform) ? "⌥" : "Alt";
  }
  // Phones and tablets get a tap-through tour instead of a prompt to type in.
  // The calendar needs a keyboard, so the tour ends in an email reminder
  // rather than a link into the app. crt.css uses the same media query.
  const touch = !window.matchMedia("(hover: hover) and (pointer: fine)")
    .matches;
  // The visible day columns, mirrored from crt.css. `.week-backdrop` owns
  // `--day-offset` and `--columns` and positions every card from them, so a
  // draft moved outside this range renders outside the grid. The stylesheet
  // cannot be imported here (plain CSS, non-module script, both copied to the
  // build verbatim), so landing-week-grid.test.ts pins these five numbers to
  // it instead.
  const NARROW_BREAKPOINT_PX = 540;
  const WIDE_FIRST_DAY = 0;
  const WIDE_COLUMNS = 7;
  const NARROW_FIRST_DAY = 3;
  const NARROW_COLUMNS = 3;
  const narrowGrid = window.matchMedia(
    `(max-width: ${NARROW_BREAKPOINT_PX}px)`,
  );
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const step = 15;
  const visibleStart = 8 * 60;
  const visibleEnd = 21 * 60;
  const duration = 60;
  const noon = 12 * 60;
  const moves = {
    ArrowUp: { minutes: -step, days: 0 },
    ArrowDown: { minutes: step, days: 0 },
    ArrowLeft: { minutes: 0, days: -1 },
    ArrowRight: { minutes: 0, days: 1 },
  };
  let draft = null;
  let stage = 0; // ready, drafted, nudged to noon, moved to a new day
  let landedDay = null;
  let moveLine = null;
  let animation;

  const history = [];
  let cursor = 0;
  let unfinished = "";

  function print(value, className = "") {
    const line = document.createElement("p");
    line.className = className;
    line.textContent = value;
    transcript.append(line);
    while (transcript.childElementCount > 18) {
      transcript.firstElementChild.remove();
    }
    transcript.scrollTop = transcript.scrollHeight;
    // A new line moves everything below it, so keep the draft card clear.
    panDraftOnMobile();
    return line;
  }

  function formatTime(minutes) {
    const h = Math.floor(minutes / 60);
    return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }

  function firstVisibleDay() {
    return narrowGrid.matches ? NARROW_FIRST_DAY : WIDE_FIRST_DAY;
  }

  function lastVisibleDay() {
    return narrowGrid.matches
      ? NARROW_FIRST_DAY + NARROW_COLUMNS - 1
      : WIDE_FIRST_DAY + WIDE_COLUMNS - 1;
  }

  function panDraftOnMobile() {
    weekBackdrop.style.removeProperty("--demo-pan");
    if (!draft || !narrowGrid.matches) return;
    const card = weekDraft.getBoundingClientRect();
    const target = Math.min(
      (touch ? reminder : tryArea).getBoundingClientRect().bottom + 12,
      Math.min(window.innerHeight, footer.getBoundingClientRect().top) -
        card.height -
        10,
    );
    if (card.top < target) {
      weekBackdrop.style.setProperty("--demo-pan", `${target - card.top}px`);
    }
  }

  function refreshGuide() {
    const count = `${stage}/3 complete`;
    if (counter.textContent !== count) counter.textContent = count;
    milestones.forEach((item, index) => {
      const done = index < stage;
      item.toggleAttribute("data-done", done);
      item.firstElementChild.textContent = done ? "✓" : String(index + 1);
      if (index === stage) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    hint.hidden = touch || stage !== 0;
    example.hidden = touch || stage !== 0;
    replay.hidden = touch || stage !== 3;
    let nextKey;
    if (touch) {
      // The tour button names each step, so it needs no hint.
      draftHint.textContent = "";
      refreshTour();
    } else if (stage === 0) {
      draftHint.textContent = "";
    } else if (stage === 1) {
      const distance = Math.abs(draft.time - noon) / step;
      const later = draft.time < noon;
      nextKey = later ? "ArrowDown" : "ArrowUp";
      draftHint.textContent = `Get it to noon. ${distance} ${distance === 1 ? "nudge" : "nudges"} ${later ? "later" : "earlier"}.`;
    } else if (stage === 2) {
      const right = draft.day < lastVisibleDay();
      nextKey = right ? "ArrowRight" : "ArrowLeft";
      draftHint.textContent = `Move the draft to ${days[draft.day + (right ? 1 : -1)]}. Either direction counts.`;
    } else {
      draftHint.textContent = "Demo complete.";
    }
    for (const button of controls) {
      const key = button.dataset.draftKey;
      const isNext = key === nextKey;
      button.hidden =
        touch ||
        (!isNext && !(key === "Escape" && (stage === 1 || stage === 2)));
      button.classList.toggle("is-next", isNext);
    }
  }

  // One button per step, showing the keys a desktop visitor would press.
  // Once the tour ends, the email reminder takes its place.
  function refreshTour() {
    draftActions.hidden = stage === 3;
    reminderSummary.classList.toggle("is-next", stage === 3);
    if (stage === 3) return;
    const [label, keys] = [
      ["Draft an event", "1130 ↵"],
      ["Nudge it to noon", "⇧ ↓"],
      [`Move it to ${days[(draft?.day ?? 0) + 1]}`, "⇧ →"],
    ][stage];
    tourLabel.textContent = label;
    tourKeys.textContent = keys;
  }

  const pause = (ms) =>
    new Promise((resolve) =>
      setTimeout(resolve, reduceMotion.matches ? 0 : ms),
    );
  let touring = false;

  async function tourStep() {
    if (touring) return;
    touring = true;
    try {
      if (stage === 0) {
        input.value = "";
        for (const char of "1130") {
          input.value += char;
          await pause(110);
        }
        await pause(200);
        run(input.value);
      } else if (stage === 1) {
        const key = draft.time < noon ? "ArrowDown" : "ArrowUp";
        for (let n = Math.abs(draft.time - noon) / step; n > 0; n--) {
          act(key);
          if (n > 1) await pause(350);
        }
      } else if (stage === 2) {
        act("ArrowRight");
        reminderSummary.focus({ preventScroll: true });
      }
    } finally {
      touring = false;
    }
  }

  function refreshDraft(animate) {
    const before =
      !weekDraft.hidden && animate && !reduceMotion.matches
        ? weekDraft.getBoundingClientRect()
        : null;
    animation?.cancel();
    weekDraft.hidden = !draft;
    landingColumn.hidden = landedDay === null;
    landingMark.hidden = landedDay === null;
    weekDraft.toggleAttribute("data-landed", landedDay !== null);
    refreshGuide();
    if (!draft) {
      panDraftOnMobile();
      return;
    }

    weekDraft.style.setProperty("--day", String(draft.day + 1));
    weekDraft.style.setProperty("--minute", String(draft.time - visibleStart));
    draftTime.textContent = formatTime(draft.time);

    if (landedDay !== null) {
      landingColumn.style.setProperty("--day", String(landedDay + 1));
    }
    panDraftOnMobile();

    if (before) {
      const after = weekDraft.getBoundingClientRect();
      animation = weekDraft.animate(
        [
          {
            transform: `translate(${before.left - after.left}px, ${before.top - after.top}px)`,
          },
          { transform: "translate(0, 0)" },
        ],
        { duration: 180, easing: "ease-out" },
      );
    }
  }

  function resetDraft() {
    draft = null;
    stage = 0;
    landedDay = null;
    moveLine = null;
    refreshDraft(false);
  }

  function act(key) {
    if (!draft) return;
    if (key === "Escape") {
      resetDraft();
      transcript.replaceChildren();
      print("Draft discarded.");
      return;
    }
    const movement = moves[key];
    if (!movement) return;
    const day = draft.day + movement.days;
    const time = draft.time + movement.minutes;
    const min = firstVisibleDay();
    const max = lastVisibleDay();
    if (
      day < min ||
      day > max ||
      time < visibleStart ||
      time + duration > visibleEnd
    ) {
      moveLine?.remove();
      moveLine = print("Edge of this demo. Try the other direction.");
      return;
    }

    const reachedNoon = stage === 1 && time === noon;
    const movedDay = movement.days !== 0;
    const finished = stage === 2 && movedDay;
    if (reachedNoon) stage = 2;
    if (finished) stage = 3;
    draft = { day, time };
    if (movedDay) {
      landedDay = day;
      landingColumn.hidden = true;
      // Restart the sweep on every successful column move.
      void landingColumn.offsetWidth;
    }
    const message = finished
      ? `✓ Landed on ${days[day]}. ${touch ? "That's Compass." : "Three shortcuts learned."}`
      : reachedNoon
        ? "✓ Noon, right on time."
        : movedDay
          ? `✓ Moved to ${days[day]}, ${formatTime(time)}.`
          : `${days[day]} ${formatTime(time)}.`;
    moveLine?.remove();
    const line = print(message, "ok");
    moveLine = reachedNoon || finished ? null : line;
    refreshDraft(true);
  }

  function run(raw) {
    const command = raw.trim().toLowerCase();
    if (!command) return;
    if (history.at(-1) !== raw) history.push(raw);
    if (history.length > 20) history.shift();
    cursor = history.length;
    unfinished = "";
    input.value = "";

    if (command === "clear") {
      resetDraft();
      transcript.replaceChildren();
      return;
    }
    if (command === "1130") transcript.replaceChildren();
    print(`compass:~$ ${raw}`, "echo");
    switch (command) {
      case "1130":
        draft = { day: 4, time: 11 * 60 + 30 };
        stage = 1;
        landedDay = null;
        moveLine = null;
        refreshDraft(false);
        print("✓ Draft placed at 11:30 AM.", "ok");
        break;
      case "?":
      case "help":
        print(
          "1130   draft an event\nShift+↑/↓   move 15 min\nShift+←/→   move a day\nEsc    discard the draft\nclear  reset the demo\nopen   open Compass Calendar",
        );
        break;
      case "open":
        document.getElementById("open-calendar").click();
        break;
      default:
        print(
          `compass: unknown command: ${raw}\nType help for available commands.`,
        );
    }
  }

  form.hidden = false;
  progress.hidden = false;
  draftActions.hidden = false;
  document.getElementById("open-keycap").hidden = false;
  openCalendar.setAttribute("aria-keyshortcuts", "Alt+O");
  if (touch) {
    form.inert = true;
    document.getElementById("tour-intro").hidden = false;
    tourButton.hidden = false;
    reminder.hidden = false;
    tourButton.addEventListener("click", tourStep);
    reminder.addEventListener("toggle", panDraftOnMobile);
  }
  refreshDraft(false);
  if (!touch && document.activeElement === document.body) {
    input.focus({ preventScroll: true });
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run(input.value);
    input.focus({ preventScroll: true });
  });
  example.addEventListener("click", () => {
    run("1130");
    input.focus({ preventScroll: true });
  });
  function restartDemo() {
    resetDraft();
    transcript.replaceChildren();
    input.value = "";
    (touch ? tourButton : input).focus({ preventScroll: true });
  }

  replay.addEventListener("click", restartDemo);
  const shell = form.closest(".shell");
  const terminal = shell.closest(".terminal");
  const clearHeldModifier = () =>
    terminal.removeAttribute("data-held-modifier");
  const showHeldModifier = (event) => {
    if (event.metaKey || event.ctrlKey || event.getModifierState("AltGraph")) {
      clearHeldModifier();
      return;
    }
    if (event.altKey && !event.shiftKey) terminal.dataset.heldModifier = "alt";
    else if (event.shiftKey && !event.altKey)
      terminal.dataset.heldModifier = "shift";
    else clearHeldModifier();
  };
  document.addEventListener("keydown", showHeldModifier, { capture: true });
  document.addEventListener("keyup", showHeldModifier, { capture: true });
  window.addEventListener("blur", clearHeldModifier);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearHeldModifier();
  });
  document.addEventListener("keydown", (event) => {
    if (event.isComposing || event.defaultPrevented || event.repeat) return;
    const target = event.target;
    if (
      target !== document.body &&
      !shell.contains(target) &&
      target !== openCalendar
    )
      return;
    if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey)
      return;
    if (event.code === "Digit1" && stage === 0) {
      event.preventDefault();
      example.click();
    } else if (event.code === "KeyO") {
      event.preventDefault();
      openCalendar.click();
    } else if (event.code === "KeyR" && stage === 3) {
      event.preventDefault();
      restartDemo();
    }
  });

  draftActions.addEventListener("click", (event) => {
    const key = event.target.closest("button[data-draft-key]")?.dataset
      .draftKey;
    if (!key) return;
    act(key);
    input.focus({ preventScroll: true });
  });
  narrowGrid.addEventListener("change", () => {
    if (!draft) return;
    draft.day = Math.min(
      lastVisibleDay(),
      Math.max(firstVisibleDay(), draft.day),
    );
    if (landedDay !== draft.day) landedDay = null;
    refreshDraft(false);
  });
  window.addEventListener("resize", panDraftOnMobile);
  shell.addEventListener("keydown", (event) => {
    if (event.isComposing || event.defaultPrevented) return;
    if (
      draft &&
      (event.key === "Escape" ||
        (event.shiftKey &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.altKey &&
          moves[event.key]))
    ) {
      event.preventDefault();
      act(event.key);
      return;
    }
    if (
      event.target !== input ||
      !["ArrowUp", "ArrowDown"].includes(event.key) ||
      history.length === 0
    )
      return;
    event.preventDefault();
    if (cursor === history.length) unfinished = input.value;
    cursor = Math.max(
      0,
      Math.min(history.length, cursor + (event.key === "ArrowUp" ? -1 : 1)),
    );
    input.value = history[cursor] ?? unfinished;
    input.setSelectionRange(input.value.length, input.value.length);
  });

  const emailForm = document.getElementById("email-form");
  const email = document.getElementById("email");
  const send = document.getElementById("send");
  const emailStatus = document.getElementById("email-status");
  emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    emailStatus.textContent = "Sending…";
    try {
      const response = await fetch(
        `${window.COMPASS_API_BASEURL ?? "/api"}/landing/desktop-reminder`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.value.trim(),
            updates: new FormData(emailForm).has("updates"),
          }),
        },
      );
      if (!response.ok || !(await response.json()).ok) throw new Error();
      emailForm.reset();
      emailStatus.textContent = "Check your inbox for the Compass link.";
      window.dispatchEvent(new Event("compass:homepage-reminder"));
    } catch {
      emailStatus.textContent = "Couldn’t send the link. Please try again.";
    } finally {
      send.disabled = false;
    }
  });
})();
