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

const desktopLanding = window.matchMedia("(hover: hover) and (pointer: fine)");
if (desktopLanding.matches) startDesktopTerminal();
else
  desktopLanding.addEventListener("change", startDesktopTerminal, {
    once: true,
  });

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
     pricing, open, help`;

const PRICING = `PRICING
     Guest      $0         This browser only.
     Compass    $7.99/mo   Google and Microsoft sync.
                           7-day free trial.
                           Cancel anytime.
     Self-host  $0         MIT source on GitHub.

     Full pricing: `;

const KNOWN_COMMANDS = [
  "help",
  "about",
  "pricing",
  "status",
  "stats",
  "open",
  "login",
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
     help         list commands
     about        what Compass is
     pricing      what it costs
     status       check Compass services`,
    ...statusSuffix,
    `
     stats        Compass by the numbers
     open         open Compass Calendar
     login        log in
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

function isStatsCommand(command) {
  return command === "stats" || command === "compass stats";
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

function startDesktopTerminal() {
  if (!desktopLanding.matches) return;
  const form = document.getElementById("prompt");
  const input = document.getElementById("command");
  const transcript = document.getElementById("transcript");
  const completionHint = document.getElementById("completion-hint");
  const openCalendar = document.getElementById("open-calendar");
  const loginLink = document.getElementById("login-link");
  const apiBase = window.COMPASS_API_BASEURL ?? "/api";
  globalThis.__compassPublicStats?.schedulePublicStatsPrefetch(apiBase);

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

  const history = [];
  let cursor = 0;
  let unfinished = "";
  const defaultCompletions = ["help", "about", "stats", "open"];
  let completions = [];
  let completionIndex = 0;
  let leaveOnTab = false;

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
      if (prefix) {
        completions = KNOWN_COMMANDS.filter((command) =>
          command.startsWith(prefix),
        );
      } else {
        completions = [...defaultCompletions];
      }
    }
    const next = completions[completionIndex];
    if (next === undefined) return;
    event.preventDefault();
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
    const previous = line.previousElementSibling;
    const start = previous?.classList.contains("echo") ? previous : line;
    transcript.scrollTop =
      transcript.scrollHeight - start.offsetTop > transcript.clientHeight
        ? start.offsetTop
        : transcript.scrollHeight;
    return line;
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

  async function printStats(command) {
    if (!statsLine || statsLine !== transcript.lastElementChild) {
      print(`compass:~$ ${command}`, "echo");
      statsLine = print("…");
    }
    const line = statsLine;
    if (line === checkingStatsLine) return;
    checkingStatsLine = line;
    try {
      const { formatPublicStatsOutput, readPublicStats } =
        globalThis.__compassPublicStats ??
        (await import("/start/public-stats.js"));
      line.textContent = formatPublicStatsOutput(
        await readPublicStats(apiBase),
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
    resetCompletion();
    const trimmed = raw.trim();
    const command = trimmed.toLowerCase().replace(/\s+/g, " ");
    if (!command) return void print("compass:~$", "echo");
    if (history.at(-1) !== trimmed) history.push(trimmed);
    if (history.length > 20) history.shift();
    cursor = history.length;
    unfinished = "";
    input.value = "";

    const name = command;

    if (name === "status") return void printStatus(trimmed);
    if (isStatsCommand(command)) return void printStats(trimmed);
    if (name === "clear") {
      transcript.replaceChildren();
      return;
    }

    print(`compass:~$ ${trimmed}`, "echo");
    const [verb] = command.split(" ");
    if (name === "about" || command === "man compass") {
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
    } else {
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
  completionHint.hidden = false;
  input.setAttribute("aria-describedby", "completion-hint");

  input.addEventListener("input", resetCompletion);
  input.addEventListener("blur", resetCompletion);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run(input.value);
    input.focus({ preventScroll: true });
  });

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
    else clearHeldModifier();
  };
  document.addEventListener("keydown", showHeldModifier, { capture: true });
  document.addEventListener("keyup", showHeldModifier, { capture: true });
  window.addEventListener("blur", clearHeldModifier);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearHeldModifier();
  });

  shell.addEventListener("click", (event) => {
    if (form.hidden || event.target.closest("a, button, input")) return;
    if (!getSelection()?.isCollapsed) return;
    input.focus({ preventScroll: true });
  });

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
    }
  });

  shell.addEventListener("keydown", (event) => {
    if (event.isComposing || event.defaultPrevented) return;
    if (event.target === input) {
      if (event.key === "Tab") {
        completeCommand(event);
        return;
      }
      if (event.key === "Escape") {
        leaveOnTab = true;
        return;
      }
    }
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
