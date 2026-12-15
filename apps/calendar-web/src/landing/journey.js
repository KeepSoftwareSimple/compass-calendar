(() => {
  const params = new URLSearchParams(window.location.search);
  for (const link of document.querySelectorAll("[data-calendar-link]")) {
    const url = new URL(link.href);
    for (const [key, value] of params) {
      if (key.startsWith("utm_")) url.searchParams.set(key, value);
    }
    link.href = url.href;
  }

  const emailForm = document.getElementById("email-form");
  const email = document.getElementById("email");
  const send = document.getElementById("send");
  const emailStatus = document.getElementById("email-status");
  const pirate = document.getElementById("email-pirate");
  let sending = false;
  send.disabled = false;

  function invalidEmail() {
    email.setAttribute("aria-invalid", "true");
    email.setAttribute("aria-describedby", "email-help email-status");
    pirate.hidden = true;
    emailStatus.textContent = "Enter a valid email address.";
  }

  email.addEventListener("invalid", (event) => {
    event.preventDefault();
    invalidEmail();
    email.focus();
  });
  email.addEventListener("input", () => {
    if (sending) return;
    email.removeAttribute("aria-invalid");
    email.setAttribute("aria-describedby", "email-help");
    pirate.hidden = true;
    emailStatus.textContent = "";
  });

  emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending) return;
    sending = true;
    send.setAttribute("aria-disabled", "true");
    email.readOnly = true;
    pirate.hidden = true;
    emailStatus.textContent = "Sending…";
    try {
      const response = await fetch(
        `${window.COMPASS_API_BASEURL ?? "/api"}/landing/desktop-reminder`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.value.trim(), updates: false }),
        },
      );
      if (response.status === 400) {
        invalidEmail();
        return;
      }
      if (!response.ok || !(await response.json()).ok) throw new Error();
      if (document.activeElement === email) email.blur();
      emailForm.reset();
      email.removeAttribute("aria-invalid");
      email.setAttribute("aria-describedby", "email-help");
      pirate.hidden = false;
      emailStatus.textContent =
        "See ye on desktop. Check your inbox for the Compass link.";
      window.dispatchEvent(new Event("compass:homepage-reminder"));
    } catch {
      emailStatus.textContent = "Couldn’t send the link. Please try again.";
    } finally {
      sending = false;
      send.removeAttribute("aria-disabled");
      email.readOnly = false;
    }
  });
})();

console.log(`
            ▄▄▄█▀▀▀▀▀▀█▄▄▄
         ▄█▀▀     ▄▄     ▀▀█▄
       ▄█▀        ██        ▀█▄
     ▄█▀          ██          ▀█▄
    ▄█           ▄██▄           █▄
    █        ▀▄  ████  ▄▀        █
   █▀          ████████          ▀█
   █  ▄▄▄▄▄▄██████▀▀██████▄▄▄▄▄▄  █
   █  ▀▀▀▀▀▀██████▄▄██████▀▀▀▀▀▀  █
   █▄          ████████          ▄█
    █        ▄▀  ████  ▀▄        █
    ▀█           ▀██▀           █▀
     ▀█▄          ██          ▄█▀
       ▀█▄        ██        ▄█▀
         ▀█▄▄     ▀▀     ▄▄█▀
            ▀▀▀█▄▄▄▄▄▄█▀▀▀

   "It is not down on any map; true places never are."

NAME
     compass - a keyboard calendar

SOURCE
     https://github.com/KeepSoftwareSimple/compass-calendar
`);

// The browser demo only accepts its own commands. No command executes on a server.
const desktopLanding = window.matchMedia("(hover: hover) and (pointer: fine)");
if (desktopLanding.matches) startDesktopDemo();
else
  desktopLanding.addEventListener("change", startDesktopDemo, { once: true });

const ABOUT = `NAME
     compass - a keyboard calendar

DESCRIPTION
     Plan your week from the keyboard. Type a time
     to draft an event. Move it with the arrow keys.
     Share your availability and let people book
     time with you.

CALENDARS
     Connect Google Calendar or Microsoft Calendar
     (personal, work, or school). Your events import,
     and edits sync both ways.

     Add a Google Meet link without leaving the
     keyboard. Share a booking page that only offers
     times you are actually free, across every
     connected calendar.

     Without an account, events stay in this browser.

SEE ALSO
     demo, pricing, open`;

const PRICING = `PRICING
     Guest      $0         This browser only.
     Compass    $7.99/mo   Google and Microsoft sync.
                           7-day free trial.
                           Cancel anytime.
     Self-host  $0         MIT source on GitHub.

     Full pricing: `;

// Listed in help, so a near miss gets a suggestion. Easter eggs are not.
const KNOWN_COMMANDS = [
  "help",
  "menu",
  "about",
  "pricing",
  "status",
  "stats",
  "demo",
  "open",
  "login",
  "replay",
  "clear",
];

/** Terminal `help` chunks; status health suffix stays on the status row only. */
function buildHelpParts(statusHeading) {
  const statusSuffix =
    statusHeading && statusHeading.dataset.health !== "unknown"
      ? [" (", statusHeading.cloneNode(true), ")"]
      : [];
  return [
    `COMMANDS
     11a          draft an event at 11 AM
     Shift+↑/↓    move the draft 15 min
     Shift+←/→    move the draft a day
     menu         show the start menu
     about        what Compass is
     pricing      what it costs
     status       check Compass services`,
    ...statusSuffix,
    `
     stats        Compass by the numbers
     open         open Compass Calendar
     login        log in
     replay       restart the demo
     clear        clear the screen`,
  ];
}

/** True when `a` becomes `b` with one insert, delete, substitution or swap. */
function oneEditApart(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const rest = (x, y) => a.slice(i + x) === b.slice(i + y);
  return (
    rest(1, 1) ||
    rest(1, 0) ||
    rest(0, 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2))
  );
}

/** Minutes after midnight for inputs like 11a, 1130, 2:15pm; otherwise null. */
function parseTime(command) {
  const match = command.match(/^(\d{1,2}):?(\d{2})?\s*(a|am|p|pm)?$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const suffix = match[3];
  if (minutes > 59 || hours > 23 || (suffix && (hours < 1 || hours > 12)))
    return null;
  if (suffix?.startsWith("p") && hours < 12) hours += 12;
  if (suffix?.startsWith("a") && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function makeDemoKeycap(children, { decorative = true } = {}) {
  const kbd = document.createElement("kbd");
  kbd.className = "demo-keycap desktop-key";
  if (decorative) kbd.setAttribute("aria-hidden", "true");
  for (const child of children) {
    if (typeof child === "string") kbd.append(child);
    else kbd.append(child);
  }
  return kbd;
}

function makeShiftKeycap({ decorative = true } = {}) {
  const shift = document.createElement("span");
  shift.dataset.modifierToken = "shift";
  shift.textContent = "Shift";
  return makeDemoKeycap([shift], { decorative });
}

function makeSingleKeycap(label, { decorative = true } = {}) {
  const chord = document.createElement("span");
  chord.className = "chord-end";
  chord.textContent = label;
  return makeDemoKeycap([chord], { decorative });
}

const ARROW_BY_DIRECTION = {
  ArrowDown: "↓",
  ArrowUp: "↑",
  ArrowLeft: "←",
  ArrowRight: "→",
};

/** Plain-language hint for #draft-hint while nudging or moving. */
function setDraftHintGesture(element, before, direction, after) {
  element.replaceChildren();
  element.append(
    before,
    " Hold ",
    makeShiftKeycap({ decorative: false }),
    " and press ",
    makeSingleKeycap(ARROW_BY_DIRECTION[direction], { decorative: false }),
    after,
  );
}

/** Terminal line when the user types instead of Shift+arrow during nudge or move. */
function terminalGestureHint(stage, draftTime, draftDay, noon, maxDay) {
  if (stage === 1) {
    const later = draftTime < noon;
    return `To nudge the draft, hold Shift and press ${later ? "↓" : "↑"} (or click ${later ? "Later" : "Earlier"}).`;
  }
  if (stage === 2) {
    const right = draftDay < maxDay;
    return `To move the draft, hold Shift and press ${right ? "→" : "←"} (or click ${right ? "Next day" : "Previous day"}).`;
  }
  return null;
}

function shouldRedirectToGestureHint(stage, name, command) {
  if (stage !== 1 && stage !== 2) return false;
  if (KNOWN_COMMANDS.includes(name)) return false;
  if (name === "about" || name === "pricing" || command === "man compass") {
    return false;
  }
  if (
    [
      "help",
      "?",
      "man",
      "open",
      "login",
      "cal",
      "date",
      "whoami",
      "history",
    ].includes(name)
  ) {
    return false;
  }
  const verb = command.split(" ")[0];
  if (verb === "echo" || verb === "sudo") return false;
  if (KNOWN_COMMANDS.some((known) => oneEditApart(command, known)))
    return false;
  return true;
}

// Landing public stats copy anchor. `month` is zero-based, so 1 is February.
// Both the day count and the date printed beside it derive from this, so the
// line cannot end up quoting one date while counting from another.
const FIRST_CODE_LOCAL = { year: 2021, month: 1, day: 1 };

function firstCodeDate(anchor = FIRST_CODE_LOCAL) {
  return new Date(anchor.year, anchor.month, anchor.day);
}

/** Local-calendar days since the first line of code. */
function daysSinceFirstCode(now = new Date(), anchor = FIRST_CODE_LOCAL) {
  const start = firstCodeDate(anchor);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today - start) / 86_400_000);
}

function formatFirstCodeDaysLine(
  days = daysSinceFirstCode(),
  anchor = FIRST_CODE_LOCAL,
) {
  const on = firstCodeDate(anchor).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${days.toLocaleString("en-US")} days since the first line of code (${on})`;
}

function formatCountLine(value, suffix) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? `${value.toLocaleString("en-US")} ${suffix}`
    : null;
}

function formatPublicStatsOutput(stats, now = new Date()) {
  const daysLine = formatFirstCodeDaysLine(daysSinceFirstCode(now));
  const signupsLine = formatCountLine(
    stats?.signups,
    "people have signed up for Compass",
  );
  const eventsLine = formatCountLine(
    stats?.events,
    "events processed by Compass",
  );
  if (!signupsLine || !eventsLine) {
    return ["Stats unavailable.", daysLine].join("\n");
  }
  return [signupsLine, eventsLine, daysLine].join("\n");
}

function startDesktopDemo() {
  if (!desktopLanding.matches) return;
  const form = document.getElementById("prompt");
  const input = document.getElementById("command");
  const transcript = document.getElementById("transcript");
  const preview = document.getElementById("command-preview");
  const completionHint = document.getElementById("completion-hint");
  const weekDraft = document.getElementById("week-draft");
  const example = document.getElementById("try-shortcut");
  const hint = document.getElementById("shell-hint");
  const draftTime = document.getElementById("week-draft-time");
  const weekBackdrop = document.querySelector(".week-backdrop");
  const tryArea = document.querySelector(".try-area");
  const footer = document.querySelector(".site-footer");
  const startMenu = document.getElementById("start-menu");
  const draftActions = document.getElementById("draft-actions");
  const apiBase = window.COMPASS_API_BASEURL ?? "/api";
  globalThis.__compassPublicStats?.schedulePublicStatsPrefetch(apiBase);
  const draftHint = document.getElementById("draft-hint");
  const progress = document.getElementById("demo-progress");
  const counter = document.getElementById("demo-count");
  const milestones = [...progress.querySelectorAll("li")];
  const controls = [...draftActions.querySelectorAll("[data-draft-key]")];
  const replay = document.getElementById("replay-demo");
  const demoVideo = document.getElementById("demo-video");
  const openCalendar = document.getElementById("open-calendar");
  const loginLink = document.getElementById("login-link");
  const landingColumn = document.getElementById("week-success-column");
  const landingMark = document.getElementById("week-success-mark");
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
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const step = 15;
  const visibleStart = 8 * 60;
  const visibleEnd = 21 * 60;
  const duration = 60;
  const noon = 12 * 60;
  const draftTimes = [11 * 60, 11 * 60 + 30];
  const moves = {
    ArrowUp: { minutes: -step, days: 0 },
    ArrowDown: { minutes: step, days: 0 },
    ArrowLeft: { minutes: 0, days: -1 },
    ArrowRight: { minutes: 0, days: 1 },
  };
  let inMenu = true;
  let draft = null;
  let stage = 0; // ready, drafted, nudged to noon, moved to a new day
  let landedDay = null;
  let moveLine = null;
  let animation;

  const history = [];
  let cursor = 0;
  let unfinished = "";

  const examples = ["demo", "about", "pricing"];
  let previewTimer;
  let previewCommand;
  let completions = [];
  let completionIndex = 0;
  let leaveOnTab = false;

  function stopPreview() {
    window.clearTimeout(previewTimer);
    previewCommand = undefined;
    preview.textContent = "";
  }

  // A brief, visual-only example. It never fills, submits, or enters history.
  function showPreview(index = 0, characters = 1) {
    const sample = examples[index];
    previewCommand = sample;
    if (reduceMotion.matches) {
      preview.textContent = sample;
      return;
    }
    preview.textContent = sample.slice(0, characters);
    if (characters < sample.length) {
      previewTimer = window.setTimeout(
        () => showPreview(index, characters + 1),
        75,
      );
    } else if (index + 1 < examples.length) {
      previewTimer = window.setTimeout(() => showPreview(index + 1), 850);
    } else {
      previewTimer = window.setTimeout(() => {
        previewCommand = examples[0];
        preview.textContent = previewCommand;
      }, 850);
    }
  }

  function resetCompletion() {
    completions = [];
    completionIndex = 0;
    leaveOnTab = false;
  }

  function completeCommand(event) {
    if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey)
      return;
    if (leaveOnTab) return;
    if (completionIndex === 0) {
      const prefix = input.value.trim().toLowerCase();
      const defaults = inMenu
        ? examples
        : draft
          ? ["help", "replay", "menu"]
          : ["11a", "1130", "help"];
      if (prefix) {
        const candidates = draft
          ? KNOWN_COMMANDS
          : [...KNOWN_COMMANDS, "11a", "1130"];
        completions = candidates.filter((command) =>
          command.startsWith(prefix),
        );
      } else {
        const start = Math.max(0, defaults.indexOf(previewCommand));
        completions = [...defaults.slice(start), ...defaults.slice(0, start)];
      }
    }
    const next = completions[completionIndex];
    // After a full pass, a normal Tab leaves the prompt. Shift+Tab also
    // always leaves, and Escape lets visitors skip the pass entirely.
    if (next === undefined) return;
    event.preventDefault();
    stopPreview();
    input.value = next;
    input.setSelectionRange(next.length, next.length);
    completionIndex += 1;
  }

  function print(value, className = "") {
    const line = document.createElement("p");
    line.className = className;
    line.append(...(Array.isArray(value) ? value : [value]));
    transcript.append(line);
    while (transcript.childElementCount > 18) {
      transcript.firstElementChild.remove();
    }
    // Long output, like the man page, starts at its top, not its last line.
    const previous = line.previousElementSibling;
    const start = previous?.classList.contains("echo") ? previous : line;
    transcript.scrollTop =
      transcript.scrollHeight - start.offsetTop > transcript.clientHeight
        ? start.offsetTop
        : transcript.scrollHeight;
    // A new line moves everything below it, so keep the draft card clear.
    panDraftOnNarrowGrid();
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

  function panDraftOnNarrowGrid() {
    weekBackdrop.style.removeProperty("--demo-pan");
    if (!draft || !narrowGrid.matches) return;
    const card = weekDraft.getBoundingClientRect();
    const target = Math.min(
      tryArea.getBoundingClientRect().bottom + 12,
      Math.min(window.innerHeight, footer.getBoundingClientRect().top) -
        card.height -
        10,
    );
    if (card.top < target) {
      weekBackdrop.style.setProperty("--demo-pan", `${target - card.top}px`);
    }
  }

  function refreshGuide() {
    startMenu.hidden = !inMenu;
    progress.hidden = inMenu;
    draftActions.hidden = inMenu;
    const count = `${stage}/3 complete`;
    if (counter.textContent !== count) counter.textContent = count;
    milestones.forEach((item, index) => {
      const done = index < stage;
      item.toggleAttribute("data-done", done);
      item.firstElementChild.textContent = done ? "✓" : String(index + 1);
      if (index === stage) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    hint.hidden = inMenu || stage !== 0;
    const activeHint = inMenu
      ? "menu-hint"
      : stage === 0
        ? "shell-hint"
        : "draft-hint";
    input.setAttribute("aria-describedby", `${activeHint} completion-hint`);
    example.hidden = stage !== 0;
    replay.hidden = stage !== 3;
    demoVideo.hidden = stage !== 3;
    let nextKey;
    if (stage === 0) {
      draftHint.replaceChildren();
    } else if (stage === 1) {
      const distance = Math.abs(draft.time - noon) / step;
      nextKey = draft.time < noon ? "ArrowDown" : "ArrowUp";
      setDraftHintGesture(
        draftHint,
        `Get it to noon. ${distance} more ${distance === 1 ? "nudge" : "nudges"}.`,
        nextKey,
        nextKey === "ArrowDown"
          ? " to nudge it later."
          : " to nudge it earlier.",
      );
    } else if (stage === 2) {
      const right = draft.day < lastVisibleDay();
      nextKey = right ? "ArrowRight" : "ArrowLeft";
      const targetDay = days[draft.day + (right ? 1 : -1)];
      setDraftHintGesture(
        draftHint,
        `Move the draft to ${targetDay}.`,
        nextKey,
        " to move it.",
      );
    } else {
      draftHint.textContent = "Demo complete.";
    }
    for (const button of controls) {
      const isNext = button.dataset.draftKey === nextKey;
      button.hidden = !isNext;
      button.classList.toggle("is-next", isNext);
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
      panDraftOnNarrowGrid();
      return;
    }

    weekDraft.style.setProperty("--day", String(draft.day + 1));
    weekDraft.style.setProperty("--minute", String(draft.time - visibleStart));
    draftTime.textContent = formatTime(draft.time);

    if (landedDay !== null) {
      landingColumn.style.setProperty("--day", String(landedDay + 1));
    }
    panDraftOnNarrowGrid();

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
      ? `✓ Scheduled for ${days[day]}. Fun!`
      : reachedNoon
        ? "✓ Pushed back to noon."
        : movedDay
          ? `✓ Moved to ${days[day]}, ${formatTime(time)}.`
          : `${days[day]} ${formatTime(time)}.`;
    moveLine?.remove();
    const line = print(message, "ok");
    moveLine = reachedNoon || finished ? null : line;
    refreshDraft(true);
  }

  function showMenu() {
    inMenu = true;
    resetDraft();
    transcript.replaceChildren();
  }

  function startDemo() {
    inMenu = false;
    resetDraft();
    transcript.replaceChildren();
  }

  function placeDraft(time, command) {
    inMenu = false;
    transcript.replaceChildren();
    print(`compass:~$ ${command}`, "echo");
    draft = { day: 4, time };
    stage = 1;
    landedDay = null;
    moveLine = null;
    refreshDraft(false);
    print(`✓ Draft placed at ${formatTime(time)}.`, "ok");
  }

  function printCalendar() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const title = `${months[month]} ${year}`;
    const nodes = [
      `${" ".repeat(Math.floor((20 - title.length) / 2))}${title}\nSu Mo Tu We Th Fr Sa\n`,
    ];
    const lastDate = new Date(year, month + 1, 0).getDate();
    let line = "   ".repeat(new Date(year, month, 1).getDay());
    for (let date = 1; date <= lastDate; date += 1) {
      const label = String(date).padStart(2, " ");
      if (date === now.getDate()) {
        nodes.push(line);
        const today = document.createElement("span");
        today.className = "today";
        today.textContent = label;
        nodes.push(today);
        line = "";
      } else {
        line += label;
      }
      if (new Date(year, month, date).getDay() === 6 || date === lastDate) {
        nodes.push(`${line}\n`);
        line = "";
      } else {
        line += " ";
      }
    }
    print(nodes);
  }

  function printDate() {
    const now = new Date();
    const zone =
      new Intl.DateTimeFormat("en-US", { timeZoneName: "short" })
        .formatToParts(now)
        .find((part) => part.type === "timeZoneName")?.value ?? "";
    const clock = [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map((part) => String(part).padStart(2, "0"))
      .join(":");
    print(
      `${days[now.getDay()]} ${months[now.getMonth()].slice(0, 3)} ${String(now.getDate()).padStart(2, " ")} ${clock} ${zone} ${now.getFullYear()}`,
    );
  }

  function printPricing() {
    const link = document.createElement("a");
    link.href = "/pricing";
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "compasscalendar.com/pricing";
    print([PRICING, link]);
  }

  function printHelp() {
    print(buildHelpParts(document.querySelector(".status-overview-label")));
  }

  let statusLine;
  let checkingStatusLine;
  let statsLine;
  let checkingStatsLine;
  function isStatsCommand(command) {
    return command === "stats" || command === "compass stats";
  }
  async function printStats(command) {
    if (!statsLine || statsLine !== transcript.lastElementChild) {
      print(`compass:~$ ${command}`, "echo");
      statsLine = print("…");
    }
    const line = statsLine;
    if (line === checkingStatsLine) return;
    checkingStatsLine = line;
    try {
      const statsApi = globalThis.__compassPublicStats;
      if (!statsApi) throw new Error();
      line.textContent = formatPublicStatsOutput(
        await statsApi.readPublicStats(apiBase),
      );
    } catch {
      line.textContent = "Stats unavailable.";
    } finally {
      if (checkingStatsLine === line) checkingStatsLine = undefined;
    }
  }

  async function printStatus(command) {
    if (!statusLine || statusLine !== transcript.lastElementChild) {
      print(`compass:~$ ${command}`, "echo");
      statusLine = print("Checking services…");
    }
    const line = statusLine;
    if (line === checkingStatusLine) return;
    checkingStatusLine = line;
    try {
      const { readLandingStatus, renderTerminalStatus } = await import(
        "/start/service-status.js"
      );
      renderTerminalStatus(line, await readLandingStatus());
    } catch {
      line.textContent = "Live status unavailable.";
    } finally {
      if (checkingStatusLine === line) checkingStatusLine = undefined;
    }
  }

  function run(raw) {
    stopPreview();
    resetCompletion();
    const trimmed = raw.trim();
    const command = trimmed.toLowerCase().replace(/\s+/g, " ");
    // Like a shell, an empty Enter leaves a bare prompt behind.
    if (!command) return void print("compass:~$", "echo");
    if (history.at(-1) !== trimmed) history.push(trimmed);
    if (history.length > 20) history.shift();
    cursor = history.length;
    unfinished = "";
    input.value = "";

    const menuChoice = inMenu ? { 1: "about", 2: "demo", 3: "pricing" } : {};
    const name = menuChoice[command] ?? command;
    const time = name === command ? parseTime(command) : null;

    if (name === "status") return void printStatus(trimmed);
    if (isStatsCommand(command)) return void printStats(trimmed);
    if (name === "clear") {
      transcript.replaceChildren();
      if (!inMenu) resetDraft();
      return;
    }
    if (name === "menu") return showMenu();
    if (name === "demo" || name === "replay") return startDemo();
    if (draftTimes.includes(time) && !draft) return placeDraft(time, trimmed);

    print(`compass:~$ ${trimmed}`, "echo");
    const [verb] = command.split(" ");
    function printGestureHintIfNeeded() {
      if (!draft || !shouldRedirectToGestureHint(stage, name, command)) {
        return false;
      }
      const hint = terminalGestureHint(
        stage,
        draft.time,
        draft.day,
        noon,
        lastVisibleDay(),
      );
      if (!hint) return false;
      print(hint);
      return true;
    }
    if (["1", "2", "3"].includes(name)) {
      if (!printGestureHintIfNeeded()) {
        print(`compass: ${name}: command not found. Type menu for options.`);
      }
    } else if (time !== null && draft) {
      if (!printGestureHintIfNeeded()) {
        print(
          `compass: draft exists at ${days[draft.day]} ${formatTime(draft.time)}. Type clear to start over.`,
        );
      }
    } else if (time !== null) {
      print("compass: demo drafts at 11a only. The calendar takes any time.");
    } else if (name === "about" || command === "man compass") {
      print(ABOUT);
    } else if (name === "pricing") {
      printPricing();
    } else if (name === "help" || name === "?" || name === "man") {
      printHelp();
    } else if (name === "open") {
      openCalendar.click();
    } else if (name === "login") {
      loginLink.click();
    } else if (name === "cal") {
      printCalendar();
    } else if (name === "date") {
      printDate();
    } else if (name === "whoami") {
      print("guest");
    } else if (name === "history") {
      print(
        history
          .map((entry, index) => `${String(index + 1).padStart(5)}  ${entry}`)
          .join("\n"),
      );
    } else if (verb === "echo") {
      print(trimmed.slice(5));
    } else if (verb === "sudo") {
      print(
        "guest is not in the sudoers file. This incident will be reported.",
      );
    } else if (!printGestureHintIfNeeded()) {
      const guess = KNOWN_COMMANDS.find((known) =>
        oneEditApart(command, known),
      );
      print(
        guess
          ? `compass: ${trimmed}: command not found. Did you mean ${guess}?`
          : `compass: ${trimmed}: command not found\nType help for commands.`,
      );
    }
  }

  form.hidden = false;
  for (const keycap of document.querySelectorAll("[data-command-keycap]")) {
    keycap.hidden = false;
  }
  for (const label of document.querySelectorAll("[data-alt-label]")) {
    label.textContent = /Mac/.test(navigator.platform) ? "⌥" : "Alt";
  }
  refreshDraft(false);
  completionHint.hidden = false;
  showPreview();
  // An inactive tab can deny the first focus request. Retry only until focus
  // lands or the visitor interacts, never over another focused control.
  const initialFocus = new AbortController();
  const initialFocusOptions = { signal: initialFocus.signal };
  const finishInitialFocus = () => initialFocus.abort();
  function focusInitialPrompt() {
    if (document.hidden || !desktopLanding.matches) return;
    if (
      document.activeElement === document.body ||
      document.activeElement === document.documentElement
    ) {
      input.focus({ preventScroll: true });
    }
    if (
      document.activeElement !== document.body &&
      document.activeElement !== document.documentElement
    )
      finishInitialFocus();
  }
  window.addEventListener("focus", focusInitialPrompt, initialFocusOptions);
  window.addEventListener("pageshow", focusInitialPrompt, initialFocusOptions);
  document.addEventListener(
    "visibilitychange",
    focusInitialPrompt,
    initialFocusOptions,
  );
  for (const type of ["pointerdown", "keydown", "focusin"])
    document.addEventListener(type, finishInitialFocus, {
      ...initialFocusOptions,
      capture: true,
    });
  focusInitialPrompt();
  input.addEventListener("input", () => {
    stopPreview();
    resetCompletion();
  });
  input.addEventListener("blur", () => {
    stopPreview();
    resetCompletion();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run(input.value);
    input.focus({ preventScroll: true });
  });
  startMenu.addEventListener("click", (event) => {
    const command = event.target.closest("button[data-menu-command]")?.dataset
      .menuCommand;
    if (!command) return;
    run(command);
    input.focus({ preventScroll: true });
  });
  example.addEventListener("click", () => {
    run("11a");
    input.focus({ preventScroll: true });
  });
  replay.addEventListener("click", () => {
    run("replay");
    input.value = "";
    input.focus({ preventScroll: true });
  });
  const shell = form.closest(".shell");
  const terminal = shell.closest(".terminal");
  // A click anywhere in the terminal puts you back at the prompt, unless it
  // hit a control or selected some output to copy.
  shell.addEventListener("click", (event) => {
    if (form.hidden || event.target.closest("a, button, input, iframe")) return;
    if (!getSelection()?.isCollapsed) return;
    input.focus({ preventScroll: true });
  });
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

  // Alt chords use event.code, since Option+letter types a symbol on a Mac.
  document.addEventListener("keydown", (event) => {
    if (event.isComposing || event.defaultPrevented || event.repeat) return;
    const target = event.target;
    if (target !== document.body && !shell.contains(target)) return;
    if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey)
      return;
    const link = { KeyC: openCalendar, KeyL: loginLink }[event.code];
    if (link) {
      event.preventDefault();
      link.click();
    } else if (event.code === "KeyR" && stage === 3) {
      event.preventDefault();
      replay.click();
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
  window.addEventListener("resize", panDraftOnNarrowGrid);
  shell.addEventListener("keydown", (event) => {
    if (event.isComposing || event.defaultPrevented) return;
    if (event.target === input) {
      if (event.key === "Tab") {
        completeCommand(event);
        return;
      }
      if (event.key === "Escape") {
        stopPreview();
        leaveOnTab = true;
        return;
      }
    }
    if (
      draft &&
      event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      moves[event.key]
    ) {
      event.preventDefault();
      act(event.key);
      return;
    }
    // The two shell keys every developer tries: Ctrl+C drops the line,
    // Ctrl+L clears the screen. Ctrl+C with a selection still copies.
    if (
      event.target === input &&
      event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      !event.shiftKey
    ) {
      const selected = input.selectionStart !== input.selectionEnd;
      if (event.code === "KeyC" && !selected) {
        event.preventDefault();
        print(`compass:~$ ${input.value}^C`, "echo");
        input.value = "";
        stopPreview();
        resetCompletion();
        cursor = history.length;
        unfinished = "";
        return;
      }
      if (event.code === "KeyL") {
        event.preventDefault();
        transcript.replaceChildren();
        return;
      }
    }
    if (
      event.target !== input ||
      !["ArrowUp", "ArrowDown"].includes(event.key) ||
      history.length === 0
    )
      return;
    event.preventDefault();
    stopPreview();
    resetCompletion();
    if (cursor === history.length) unfinished = input.value;
    cursor = Math.max(
      0,
      Math.min(history.length, cursor + (event.key === "ArrowUp" ? -1 : 1)),
    );
    input.value = history[cursor] ?? unfinished;
    input.setSelectionRange(input.value.length, input.value.length);
  });
}
