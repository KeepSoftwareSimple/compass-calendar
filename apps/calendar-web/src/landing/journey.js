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
  const draftActions = document.getElementById("draft-actions");
  const draftHint = document.getElementById("draft-hint");
  const desktopPointer = window.matchMedia(
    "(hover: hover) and (pointer: fine)",
  );
  const narrowGrid = window.matchMedia("(max-width: 540px)");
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
  let reachedNoon = false;
  let moveLine = null;
  let animation;

  const history = [];
  let cursor = 0;
  let unfinished = "";
  let tracked = false;

  function print(value, className = "") {
    const line = document.createElement("p");
    line.className = className;
    line.textContent = value;
    transcript.append(line);
    while (transcript.childElementCount > 18) {
      transcript.firstElementChild.remove();
    }
    transcript.scrollTop = transcript.scrollHeight;
    return line;
  }

  function formatTime(minutes) {
    const h = Math.floor(minutes / 60);
    return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }

  function panDraftOnMobile() {
    weekBackdrop.style.removeProperty("--demo-pan");
    if (!draft || !narrowGrid.matches) return;
    const card = weekDraft.getBoundingClientRect();
    const target = Math.min(
      tryArea.getBoundingClientRect().bottom + 12,
      window.innerHeight - card.height - 20,
    );
    if (card.top < target) {
      weekBackdrop.style.setProperty("--demo-pan", `${target - card.top}px`);
    }
  }

  function refreshDraft(animate) {
    const before =
      !weekDraft.hidden && animate && !reduceMotion.matches
        ? weekDraft.getBoundingClientRect()
        : null;
    animation?.cancel();
    const active = draft !== null;
    weekDraft.hidden = !active;
    draftActions.hidden = !active;
    hint.hidden = active;
    if (!active) {
      panDraftOnMobile();
      return;
    }

    weekDraft.style.setProperty("--day", String(draft.day + 1));
    weekDraft.style.setProperty("--minute", String(draft.time - visibleStart));
    draftTime.textContent = formatTime(draft.time);

    const distance = Math.abs(draft.time - noon) / step;
    draftHint.textContent = reachedNoon
      ? "Try a different day. Same time, new column."
      : desktopPointer.matches
        ? `Make it noon: Shift+${draft.time < noon ? "↓" : "↑"} × ${distance}.`
        : `Make it noon: tap ${draft.time < noon ? "Later" : "Earlier"} ${distance === 1 ? "once" : distance === 2 ? "twice" : `${distance} times`}.`;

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
    reachedNoon = false;
    moveLine = null;
    refreshDraft(false);
  }

  function act(key) {
    if (!draft) return;
    if (key === "Escape") {
      resetDraft();
      print("Draft discarded. Try 1130 again.");
      return;
    }
    const movement = moves[key];
    if (!movement) return;
    const day = draft.day + movement.days;
    const time = draft.time + movement.minutes;
    const min = narrowGrid.matches ? 3 : 0;
    const max = narrowGrid.matches ? 5 : 6;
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

    draft = { day, time };
    const justReachedNoon = !reachedNoon && time === noon;
    reachedNoon ||= justReachedNoon;
    refreshDraft(true);
    moveLine?.remove();
    moveLine = print(
      justReachedNoon
        ? `${days[day]} noon. No form required.`
        : `${days[day]} ${formatTime(time)}. Not saved.`,
      "ok",
    );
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
    print(`compass:~$ ${raw}`, "echo");
    switch (command) {
      case "1130":
        draft = { day: 4, time: 11 * 60 + 30 };
        reachedNoon = false;
        moveLine = null;
        refreshDraft(false);
        print("11:30 AM draft. Not saved.", "ok");
        if (!tracked) {
          tracked = true;
          window.dispatchEvent(new Event("compass:homepage-demo-completed"));
        }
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
  example.hidden = false;
  document.getElementById("static-shortcut").hidden = true;
  if (desktopPointer.matches && document.activeElement === document.body) {
    input.focus({ preventScroll: true });
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run(input.value);
    input.focus({ preventScroll: true });
  });
  example.addEventListener("click", () => {
    run("1130");
    // Do not summon the phone's keyboard when someone chose the tap path.
    if (desktopPointer.matches) {
      input.focus({ preventScroll: true });
    }
  });
  draftActions.addEventListener("click", (event) => {
    const key = event.target.closest("button[data-draft-key]")?.dataset
      .draftKey;
    if (!key) return;
    act(key);
    if (desktopPointer.matches) {
      input.focus({ preventScroll: true });
    } else if (key === "Escape") {
      example.focus({ preventScroll: true });
    }
  });
  narrowGrid.addEventListener("change", () => {
    if (!draft) return;
    if (narrowGrid.matches) draft.day = Math.min(5, Math.max(3, draft.day));
    refreshDraft(false);
  });
  window.addEventListener("resize", panDraftOnMobile);
  input.addEventListener("keydown", (event) => {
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
    if (!["ArrowUp", "ArrowDown"].includes(event.key) || history.length === 0)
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

  const reminder = document.getElementById("desktop-reminder");
  const emailForm = document.getElementById("email-form");
  const email = document.getElementById("email");
  const send = document.getElementById("send");
  const emailStatus = document.getElementById("email-status");
  reminder.hidden = false;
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
    } catch {
      emailStatus.textContent = "Couldn’t send the link. Please try again.";
    } finally {
      send.disabled = false;
    }
  });
})();
