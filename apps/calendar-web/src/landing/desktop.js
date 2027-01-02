// The homepage desktop. The terminal only knows its own commands; nothing here runs on a server.
import {
  MYSTERIES,
  mysteryFromUrl,
  nextMystery,
  wireMystery,
} from "/start/mystery.js";
import { readPublicStats } from "/start/public-stats.js";
import {
  formatStatusReport,
  readLandingStatus,
} from "/start/service-status.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const phone = window.matchMedia("(max-width: 640px)");
const EPOCH = new Date(2021, 1, 2);
// 11:59 PM MT on Jan 2, 2027, when Stripe stops taking AHAB30.
const GIFT_ENDS = new Date("2027-01-03T06:59:00Z");
const giftOn = () => new Date() < GIFT_ENDS;

// Pixel art. # ink, . paper, o and b border tone, r muted, s raised.
const INK = {
  "#": "#2b2a27",
  ".": "#f6f3ea",
  o: "#a89c81",
  b: "#a89c81",
  r: "#948b74",
  s: "#e1d9c6",
};
const PIXELS = {
  terminal: [
    " ############## ",
    " #............# ",
    " #.##########.# ",
    " #.##########.# ",
    " #.#.########.# ",
    " #.##.#######.# ",
    " #.#.##...###.# ",
    " #.##########.# ",
    " #.##########.# ",
    " #............# ",
    " #.........oo.# ",
    " ############## ",
    "      #..#      ",
    "    ########    ",
    "    #......#    ",
    "    ########    ",
  ],
  calendar: [
    "  #  #    #  #  ",
    " ############## ",
    " #rrrrrrrrrrrr# ",
    " #rr##rrrr##rr# ",
    " ############## ",
    " #............# ",
    " #............# ",
    " #............# ",
    " #............# ",
    " #............# ",
    " #............# ",
    " #............# ",
    " #..........oo# ",
    " ############## ",
    "  oooooooooooo  ",
    "                ",
  ],
  meet: [
    "                ",
    "   ###    ###   ",
    "  #sss#  #bbb#  ",
    "  #sss#  #bbb#  ",
    "  #sss#  #bbb#  ",
    "   ###    ###   ",
    "                ",
    " ######  ###### ",
    "#ssssss##bbbbbb#",
    "#ssssss##bbbbbb#",
    "#ssssss##bbbbbb#",
    "################",
    "   #.#    #.#   ",
    "  ##.######.##  ",
    "  #..........#  ",
    "  ############  ",
  ],
  trash: [
    "      ####      ",
    "  ############  ",
    "  ############  ",
    "   #........#   ",
    "   #..#..#..#   ",
    "   #..#..#..#   ",
    "   #..#..#..#   ",
    "   #..#..#..#   ",
    "   #..#..#..#   ",
    "   #..#..#..#   ",
    "   #..#..#..#   ",
    "   #........#   ",
    "    ########    ",
  ],
  // The trash after Empty Trash: no ribs.
  trashEmpty: [
    "      ####      ",
    "  ############  ",
    "  ############  ",
    "   #........#   ",
    "   #........#   ",
    "   #........#   ",
    "   #........#   ",
    "   #........#   ",
    "   #........#   ",
    "   #........#   ",
    "   #........#   ",
    "   #........#   ",
    "    ########    ",
  ],
  gift: [
    "    ##    ##    ",
    "   #rr#  #rr#   ",
    "   #rrr##rrr#   ",
    "    ##rrrr##    ",
    " ############## ",
    " #ssssrrrrssss# ",
    " #ssssrrrrssss# ",
    " ############## ",
    "  #sssrrrrsss#  ",
    "  #sssrrrrsss#  ",
    "  #sssrrrrsss#  ",
    "  #sssrrrrsss#  ",
    "  #sssrrrrsss#  ",
    "  ############  ",
  ],
  mystery: [
    " ############## ",
    " #ssssssssssss# ",
    " ############## ",
    "  #ssssssssss#  ",
    "  #ssss##ssss#  ",
    "  #sss#ss#sss#  ",
    "  #ssssss#sss#  ",
    "  #sssss#ssss#  ",
    "  #ssss#sssss#  ",
    "  #ssssssssss#  ",
    "  #ssss#sssss#  ",
    "  #ssssssssss#  ",
    "  ############  ",
    "   oooooooooooo ",
    "                ",
  ],
  notes: [
    " ############## ",
    " #rrrrrrrrrrrr# ",
    " ############## ",
    " #............# ",
    " #.########...# ",
    " #............# ",
    " #.##########.# ",
    " #............# ",
    " #.#######....# ",
    " #............# ",
    " #.#########..# ",
    " #............# ",
    " #.........oo.# ",
    " ############## ",
    "  oooooooooooo  ",
    "                ",
  ],
};
// 3x5 digits for the calendar icon's date.
const DIGITS = [
  "#####.##.##.###",
  "##..#..#..#.###",
  "###..#####..###",
  "###..####..####",
  "#.##.####..#..#",
  "####..###..####",
  "####..####.####",
  "###..#..#..#..#",
  "####.#####.####",
  "####.####..####",
];

function calendarPixels(day) {
  const rows = PIXELS.calendar.map((row) => [...row]);
  const digits = String(day);
  const left = digits.length === 1 ? 6 : 4;
  [...digits].forEach((digit, i) => {
    const glyph = DIGITS[Number(digit)];
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 3; x++)
        if (glyph[y * 3 + x] === "#") rows[6 + y][left + i * 4 + x] = "#";
  });
  return rows.map((row) => row.join(""));
}

function pixelSvg(rows, px) {
  const width = Math.max(...rows.map((row) => row.length));
  let rects = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const c = row[x];
      let end = x + 1;
      while (row[end] === c) end++;
      if (c !== " ")
        rects += `<rect x="${x * px}" y="${y * px}" width="${(end - x) * px}" height="${px}" fill="${INK[c]}"/>`;
      x = end;
    }
  });
  return `<svg aria-hidden="true" width="${width * px}" height="${rows.length * px}" shape-rendering="crispEdges">${rects}</svg>`;
}

function drawIcons() {
  for (const el of $$("[data-pixel]")) {
    const name = el.dataset.pixel;
    const rows =
      name === "calendar" ? calendarPixels(new Date().getDate()) : PIXELS[name];
    const size = Number(el.dataset.size) || (el.closest(".menubar") ? 2 : 3);
    el.innerHTML = pixelSvg(rows, size);
  }
}

// A pixel compass rose in faded pencil, low in the corner.
function drawRose() {
  const svg = $("#rose");
  const n = 47;
  const c = 23;
  const px = 12;
  let seed = 1994;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let rects = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = x - c;
      const dy = y - c;
      const r = Math.hypot(dx, dy);
      let v = 0;
      if (Math.abs(r - 21.5) < 0.6 || Math.abs(r - 16) < 0.55) v = 1;
      if (Math.abs(dx) / 3.2 + Math.abs(dy) / 22 <= 1) v = dy < 0 ? 1 : 0.45;
      else if (Math.abs(dy) / 3.2 + Math.abs(dx) / 22 <= 1) v = 0.45;
      if (!v || (dx === 0 && dy === 0) || random() < 0.06) continue;
      const opacity = (v * (0.35 + random() * 0.65)).toFixed(2);
      rects += `<rect x="${x * px}" y="${y * px}" width="${px}" height="${px}" fill-opacity="${opacity}"/>`;
    }
  const size = n * px;
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("fill", "url(#pencil)");
  svg.innerHTML = `<defs><pattern id="pencil" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="1.3" height="4" fill="#5e5847"/></pattern></defs>${rects}`;
}

// Dates
const weekday = (date) =>
  date.toLocaleDateString("en-US", { weekday: "short" });
const monthDay = (date) =>
  date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
const clockTime = (date) =>
  date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
function isoWeek(date) {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(
    ((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7,
  );
}
const addDays = (date, days) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const isWeekend = (date) => date.getDay() === 0 || date.getDay() === 6;

function tickClock() {
  const now = new Date();
  const clock = $("#clock");
  const left =
    Math.round(
      (new Date(now.getFullYear() + 1, 0, 1) - addDays(now, 0)) / 86_400_000,
    ) - 1;
  clock.textContent = `${weekday(now)} ${monthDay(now)}  ${clockTime(now)}`;
  clock.title = `Week ${isoWeek(now)}. ${left} days left in ${now.getFullYear()}.`;
}

// Redraw on each minute boundary so the clock never lags the real time.
function scheduleClock() {
  tickClock();
  setTimeout(scheduleClock, 60_000 - (Date.now() % 60_000));
}

function fillWeek() {
  const today = new Date();
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  $("#week-label").textContent = `Week ${isoWeek(today)}`;
  $$("#week .wcol").forEach((col, i) => {
    const day = addDays(monday, i);
    col.querySelector(".wday").textContent = `${weekday(day)} ${day.getDate()}`;
    col.classList.toggle(
      "today",
      day.getTime() === addDays(today, 0).getTime(),
    );
  });
}

// The booking preview picks the second weekday from today.
function fillMonth() {
  let pick = addDays(new Date(), 1);
  for (let weekdays = 0; ; pick = addDays(pick, 1)) {
    if (!isWeekend(pick) && ++weekdays === 2) break;
  }
  const first = new Date(pick.getFullYear(), pick.getMonth(), 1);
  const last = new Date(pick.getFullYear(), pick.getMonth() + 1, 0).getDate();
  const today = new Date();
  let cells = "<span></span>".repeat(first.getDay());
  for (let d = 1; d <= last; d++) {
    const date = new Date(pick.getFullYear(), pick.getMonth(), d);
    const kind =
      d === pick.getDate()
        ? "pick"
        : date > today && !isWeekend(date)
          ? "open"
          : "past";
    cells += `<span class="day ${kind}">${d}</span>`;
  }
  $("#month").innerHTML = cells;
  $("#month-label").textContent = pick.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  $("#pick-label").textContent = `${weekday(pick)}, ${monthDay(pick)}`;
}

// Live numbers
const API_BASE = window.COMPASS_API_BASEURL ?? "/api";
let live = null;
const count = (n) => n.toLocaleString("en-US");
const msSinceEpoch = () => count(Date.now() - EPOCH.getTime());

let tick = 0;
function tickTicker() {
  const items = [`${msSinceEpoch()} ms since epoch`];
  if (live)
    items.push(
      `${count(live.signups)} people signed up`,
      `${count(live.events)} events processed`,
    );
  items.push("0 double bookings");
  $("#ticker").textContent = items[Math.floor(tick++ / 5) % items.length];
}

// Windows
let openName = "terminal";
const wins = Object.fromEntries(
  $$("[data-win]").map((win) => [win.dataset.win, win]),
);

function markTodo(key) {
  const mark = $(`[data-todo="${key}"]`);
  if (mark) mark.textContent = "[x]";
}

// The gift leaves the desktop when the offer ends, even on a page left open.
function endGift() {
  $('[data-open="gift"]')?.remove();
  if (openName === "gift") openWindow("terminal");
}

function scheduleGiftEnd() {
  const wait = GIFT_ENDS.getTime() - Date.now();
  // setTimeout fires at once past about 24 days, so only arm it inside that.
  if (wait < 2 ** 31 - 1) setTimeout(endGift, wait);
}

function openWindow(name) {
  if (name === "gift" && !giftOn()) return;
  // The mystery box opens one mystery right away.
  if (name === "mystery") name = nextMystery();
  openName = name;
  for (const [key, win] of Object.entries(wins)) {
    win.hidden = key !== name;
    win.classList.remove("shaded");
    win.style.translate = "";
  }
  for (const icon of $$(".ico"))
    icon.setAttribute(
      "aria-pressed",
      String(
        icon.dataset.open === name ||
          (icon.dataset.open === "mystery" && MYSTERIES.includes(name)),
      ),
    );
  $("#empty").hidden = Boolean(name);
  if (!name) return showQuote();
  markTodo(name);
  if (name === "terminal") focusPrompt();
}

// The empty desktop shows a life view quote, a new one each time.
let quoteIndex = -1;
function showQuote() {
  const quotes = window.COMPASS_LIFE_QUOTES;
  if (!quotes?.length) return;
  let next = Math.floor(Math.random() * quotes.length);
  if (next === quoteIndex) next = (next + 1) % quotes.length;
  quoteIndex = next;
  $("#empty").textContent = quotes[next];
}

// On a desktop the prompt always has the focus while the terminal is open.
function focusPrompt() {
  if (!phone.matches) $("#cmd").focus({ preventScroll: true });
}

function dragWindow(win, event) {
  if (event.button !== 0 || event.target.closest("button")) return;
  const [startX, startY] = [event.clientX, event.clientY];
  const [baseX, baseY] = (win.style.translate || "0px 0px")
    .split(" ")
    .map(parseFloat);
  const bar = event.currentTarget;
  bar.setPointerCapture(event.pointerId);
  win.classList.add("dragging");
  const move = (e) => {
    win.style.translate = `${baseX + e.clientX - startX}px ${baseY + e.clientY - startY}px`;
  };
  const stop = () => {
    win.classList.remove("dragging");
    bar.removeEventListener("pointermove", move);
  };
  bar.addEventListener("pointermove", move);
  bar.addEventListener("pointerup", stop, { once: true });
  bar.addEventListener("pointercancel", stop, { once: true });
}

// Terminal
const log = $("#log");
const SITE = "https://www.compasscalendar.com";
const PRICING = `Free         $0         Compass Calendar, plus a Meetings booking page.
Compass Pro  $7.99/mo   Paid sessions and one-time links.
             Eligible hosts get a 30-day paid-booking trial after Stripe setup.
Self-host    $0         MIT source on GitHub.

Scroll down or type plan for what's included.`;
const ONE = `Compass is a suite of scheduling apps for people who want to master their time.

Calendar  The fast calendar.
Meetings  Share a link and let people book time with you. Type 4 to see it.`;
const PHONE_COPY = [
  ["Type 4 to see it.", "Tap Setup meetings to see it."],
  ["Type gift.", "Tap the Gift icon."],
  [
    "Scroll down or type plan for what's included.",
    "Scroll down for what's included.",
  ],
];
const link = (text, href) => ({ text, href });
const opt = (key, text) => ({ key, text });
const INFO = {
  blog: [
    "BLOG",
    [
      link(
        "Aug 14, 2026  The real story behind Compass",
        `${SITE}/blog/about-2`,
      ),
      link("Aug 1, 2026   Join the crew", `${SITE}/blog/crew`),
      link(
        "May 5, 2026   Compass now supports self-hosting",
        `${SITE}/blog/self-host`,
      ),
      link("All posts", `${SITE}/blog`),
    ],
  ],
  privacy: [
    "PRIVACY (updated Nov 27, 2026)\n  We do not sell your personal data.\n  No cross-context ads. No third-party retargeting.\n  Ask any time to access, correct, export or delete your data.\n  Closed accounts are deleted within 30 days.",
    [link("Read the full policy", `${SITE}/privacy`)],
  ],
  terms: [
    "TERMS (updated Nov 27, 2026)\n  Plans renew until you cancel in settings. Trials convert unless canceled.\n  Prorated refunds within 30 days of a first annual payment, 7 days of a first monthly one.\n  Fair use: no malware, impersonation or breaking in.",
    [link("Read the full terms", `${SITE}/terms`)],
  ],
  docs: [
    "DOCS\n  For developers and agents.",
    [link("Open the docs", "https://docs.compasscalendar.com/docs")],
  ],
  src: [
    "SRC\n  Compass is open source under the MIT license.",
    [
      link(
        "View on GitHub",
        "https://github.com/KeepSoftwareSimple/compass-calendar",
      ),
    ],
  ],
};
const INFO_ALIAS = {
  b: "blog",
  blog: "blog",
  p: "privacy",
  privacy: "privacy",
  t: "terms",
  terms: "terms",
  d: "docs",
  docs: "docs",
  s: "src",
  src: "src",
  source: "src",
};
const OPENS = {
  demo: "calendar",
  "open calendar": "calendar",
  "open calendar.app": "calendar",
  4: "meet",
  meet: "meet",
  "open meet": "meet",
  "open meet.app": "meet",
  meetings: "meet",
  "open meetings": "meet",
  "open meetings.app": "meet",
  "open trash": "trash",
  gift: "gift",
  "open gift": "gift",
  promo: "gift",
  discount: "gift",
  mystery: "mystery",
  "mystery box": "mystery",
  "open mystery": "mystery",
  "open mystery box": "mystery",
  slop: "slop",
  "open slop.app": "slop",
  life: "life",
  "life in weeks": "life",
  trivia: "trivia",
  quiz: "quiz",
  "missing hour": "missing-hour",
  "missing-hour": "missing-hour",
};
const LS_A = ".   ..   .secrets   Calendar.app   Meetings.app   readme.txt";
const REPLIES = {
  help: "Commands: about, pricing, plan, gift, open calendar, open meetings, ls, whoami, date, status, clear",
  1: ONE,
  "what is this?": ONE,
  ls: "Calendar.app   Meetings.app   readme.txt",
  "ls -a": LS_A,
  "ls -la": LS_A,
  "cat readme.txt":
    "Thanks for poking around. Every window here opens from the keyboard, too.",
  "cat .secrets": "cat: .secrets: Is a directory",
  "ls .secrets": "backup_1994.ics",
  "ls -a .secrets": "backup_1994.ics",
  "cd .secrets": "backup_1994.ics",
  whoami: "guest (no account needed)",
  exit: "There is no exit. Only weekends.",
};

function print(text, className) {
  const line = document.createElement("span");
  if (className) line.className = className;
  line.textContent = phone.matches
    ? PHONE_COPY.reduce((t, [from, to]) => t.replace(from, to), text)
    : text;
  log.append(line);
  return line;
}

function printExtras(extras) {
  for (const item of extras) {
    if (item.href) {
      const a = document.createElement("a");
      a.href = item.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = `${item.text} ↗`;
      log.append(a);
    } else {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "opt";
      // Phones get just the name: "Blog", not "b  blog      Latest posts".
      const name = item.text.split(/\s+/)[1];
      button.textContent = phone.matches
        ? name[0].toUpperCase() + name.slice(1)
        : item.text;
      button.addEventListener("click", () => run(item.key));
      log.append(button);
    }
  }
}

function aboutText() {
  const rows = live
    ? [
        `${count(live.signups)} people have signed up for Compass`,
        `${count(live.events)} events processed by Compass`,
      ]
    : [];
  rows.push(`${msSinceEpoch()} ms since epoch`);
  return `ABOUT COMPASS\n${rows.map((row) => `  ${row}`).join("\n")}\n\nLearn more:`;
}

function pricingText() {
  return giftOn()
    ? `${PRICING}\n\nHoliday code AHAB30 until Jan 2. Type gift.`
    : PRICING;
}

// On a phone the terminal is a note: a tap swaps the menu for a page with a Back button.
function showMenu() {
  log.replaceChildren();
  $("#menu").hidden = false;
}

function showPage() {
  log.replaceChildren();
  $("#menu").hidden = true;
  const back = document.createElement("button");
  back.type = "button";
  back.className = "opt back";
  back.textContent = "← Back";
  back.addEventListener("click", () => {
    showMenu();
    $("#menu button").focus();
  });
  log.append(back);
}

function run(raw) {
  const c = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!c) return;
  if (c === "clear") {
    log.replaceChildren();
    return;
  }
  const opens = OPENS[c] !== "gift" || giftOn() ? OPENS[c] : undefined;
  if (phone.matches) {
    if (opens) return openWindow(opens);
    showPage();
  } else {
    print(`compass:~$ ${raw.trim()}`, "lcmd");
  }
  markTodo("typed");
  if (opens) {
    print(`Opening ${opens}...`);
    openWindow(opens);
  } else if (c === "2" || c === "about") {
    print(aboutText());
    printExtras([
      opt("blog", "b  blog      Latest posts"),
      opt("privacy", "p  privacy   The usual stuff"),
      opt("terms", "t  terms     Same"),
      opt("docs", "d  docs      For developers and agents"),
      opt("src", "s  src       MIT on GitHub"),
    ]);
  } else if (INFO_ALIAS[c]) {
    const [text, extras] = INFO[INFO_ALIAS[c]];
    print(text);
    printExtras(extras);
  } else if (c === "3" || c === "pricing") {
    print(pricingText());
  } else if (c === "plan") {
    print("Scrolling to the plan...");
    $("#plan").scrollIntoView({ behavior: "smooth" });
  } else if (c === "date") {
    print(new Date().toString().replace(/ GMT.*/, ""));
  } else if (c === "status") {
    const line = print("Checking services…");
    readLandingStatus().then((result) => {
      line.textContent = formatStatusReport(result);
    });
  } else if (c === "reboot") {
    print(
      "Broadcast message from root: the system is going down for reboot NOW.",
    );
    const desk = $(".desk");
    desk.classList.remove("booting");
    void desk.offsetWidth;
    desk.classList.add("booting");
  } else if (/^(cat|open) (\.secrets\/)?backup_1994\.ics$/.test(c)) {
    print("Mounting floppy...");
    openWindow("floppy");
  } else if (c.startsWith("sudo")) {
    print("Permission denied. Meetings need consent. Try: open meetings");
  } else if (REPLIES[c]) {
    print(REPLIES[c]);
  } else {
    print(`command not found: ${raw.trim()}. Try help.`);
  }
  log.scrollTop = log.scrollHeight;
  markScrolled();
  // A clicked menu or output button would otherwise keep the focus.
  focusPrompt();
}

function markScrolled() {
  log.classList.toggle("scrolled", log.scrollTop > 0);
}

// Email form for phones
function wireEmailForm() {
  const form = $("#email-form");
  const email = $("#email");
  const send = $("#send");
  const status = $("#email-status");
  const pirate = $("#email-pirate");
  let sending = false;

  function invalid() {
    email.setAttribute("aria-invalid", "true");
    pirate.hidden = true;
    status.textContent = "Enter a valid email address.";
  }
  email.addEventListener("invalid", (event) => {
    event.preventDefault();
    invalid();
    email.focus();
  });
  email.addEventListener("input", () => {
    if (sending) return;
    email.removeAttribute("aria-invalid");
    pirate.hidden = true;
    status.textContent = "";
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending) return;
    if (!email.checkValidity()) {
      invalid();
      email.focus();
      return;
    }
    sending = true;
    send.setAttribute("aria-disabled", "true");
    email.readOnly = true;
    pirate.hidden = true;
    status.textContent = "Sending…";
    try {
      const response = await fetch(`${API_BASE}/landing/desktop-reminder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.value.trim(), updates: false }),
      });
      if (response.status === 400) {
        invalid();
        return;
      }
      if (!response.ok || !(await response.json()).ok) throw new Error();
      email.blur();
      form.reset();
      email.removeAttribute("aria-invalid");
      pirate.hidden = false;
      status.textContent =
        "See ye on desktop. Check your inbox for the Compass link.";
      window.dispatchEvent(new Event("compass:homepage-reminder"));
    } catch {
      status.textContent = "Couldn’t send the link. Please try again.";
    } finally {
      sending = false;
      send.removeAttribute("aria-disabled");
      email.readOnly = false;
    }
  });
}

function wire() {
  const params = new URLSearchParams(window.location.search);
  for (const a of $$("[data-calendar-link]")) {
    const url = new URL(a.href);
    for (const [key, value] of params)
      if (key.startsWith("utm_")) url.searchParams.set(key, value);
    a.href = url.href;
  }

  for (const button of $$("[data-open]"))
    button.addEventListener("click", () => openWindow(button.dataset.open));
  for (const button of $$("[data-run]"))
    button.addEventListener("click", () => run(button.dataset.run));
  for (const button of $$("[data-cmd]"))
    button.addEventListener("click", () => {
      openWindow("terminal");
      run(button.dataset.cmd);
    });

  // Menubar: one menu open at a time, closed by a pick, a click outside or Esc.
  const menus = $$(".menu");
  const closeMenus = (except) => {
    for (const menu of menus) if (menu !== except) menu.open = false;
  };
  for (const menu of menus) {
    menu.addEventListener("toggle", () => {
      if (menu.open) closeMenus(menu);
    });
    menu.querySelector(".drop").addEventListener("click", (event) => {
      if (event.target.closest("button, a")) menu.open = false;
    });
  }
  document.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".menu")) closeMenus();
  });

  // A click anywhere in the terminal that isn't a control goes back to the prompt.
  wins.terminal.addEventListener("click", (event) => {
    if (
      !event.target.closest("a, button, input") &&
      window.getSelection()?.isCollapsed !== false
    )
      focusPrompt();
  });
  for (const win of Object.values(wins)) {
    const bar = win.querySelector(".tb");
    bar.addEventListener("pointerdown", (event) => dragWindow(win, event));
    bar.addEventListener("dblclick", () => win.classList.toggle("shaded"));
    win
      .querySelector("[data-close]")
      .addEventListener("click", () => openWindow(null));
  }

  log.addEventListener("scroll", markScrolled, { passive: true });

  const cmd = $("#cmd");
  const echo = $("#cmd-echo");
  cmd.addEventListener("input", () => {
    echo.textContent = cmd.value;
  });
  $("#prompt").addEventListener("submit", (event) => {
    event.preventDefault();
    run(cmd.value);
    cmd.value = "";
    echo.textContent = "";
  });

  $("#empty-trash").addEventListener("click", () => {
    $("#trash-full").hidden = true;
    $("#trash-empty").hidden = false;
    $('.tray [data-pixel="trash"]').innerHTML = pixelSvg(PIXELS.trashEmpty, 3);
  });
  $("#copy-code").addEventListener("click", (event) => {
    navigator.clipboard?.writeText("AHAB30").catch(() => {});
    event.currentTarget.textContent = "Copied";
  });

  // 1 to 4 run the menu, Esc closes the window, Option+O opens the app. Option+O types a symbol on a Mac, so match the key code.
  document.addEventListener("keydown", (event) => {
    if (
      event.isComposing ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.altKey && !event.shiftKey && event.code === "KeyO") {
      const cta = openName && wins[openName].querySelector("[data-alt-o]");
      if (cta) {
        event.preventDefault();
        cta.click();
      }
      return;
    }
    // The prompt has the focus by default, so 1 to 4 still run while it's empty.
    const typing =
      event.target.closest?.("input, textarea") &&
      !(event.target.id === "cmd" && !event.target.value);
    const openMenu = $(".menu[open]");
    if (event.key === "Escape" && openMenu) {
      openMenu.open = false;
      openMenu.querySelector("summary").focus();
    } else if (event.key === "Escape" && openName) {
      openWindow(null);
    } else if (
      !typing &&
      !event.altKey &&
      /^[1-4]$/.test(event.key) &&
      openName === "terminal"
    ) {
      event.preventDefault();
      run(event.key);
    } else if (
      openName === "terminal" &&
      !event.altKey &&
      event.key.length === 1 &&
      event.key !== " " &&
      !event.target.closest?.("input, textarea, select, [contenteditable]")
    ) {
      // Typing while the focus sits elsewhere still reaches the prompt.
      focusPrompt();
    }
  });

  wireEmailForm();
  wireMystery(API_BASE);
}

function start() {
  const now = new Date();
  drawIcons();
  drawRose();
  fillWeek();
  fillMonth();
  scheduleClock();
  tickTicker();
  const hhmm = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  $("#last-login").textContent =
    `Last login: ${weekday(now)} ${monthDay(now)} ${hhmm} on console`;
  $("#floppy-note").textContent =
    `1 event. Still going, ${now.getFullYear() - 1994} years later.`;
  if (giftOn()) scheduleGiftEnd();
  else endGift();
  if (phone.matches) log.replaceChildren();
  wire();
  // A shared link like /?mystery=life opens that mystery.
  openWindow(mysteryFromUrl() ?? "terminal");
  setInterval(tickTicker, 1000);
  document.addEventListener("visibilitychange", tickClock);
  readPublicStats(API_BASE).then((stats) => {
    live = stats;
  });
}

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
     compass - the fast calendar

SOURCE
     https://github.com/KeepSoftwareSimple/compass-calendar
`);
start();
