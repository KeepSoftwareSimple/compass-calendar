// The desktop's mystery box: each open goes straight to one mystery: a
// vibe-coded productivity app, life in weeks, time trivia or the quizzes.
// Plain data and DOM wiring, no server.

// Repo activity, read from the GitHub API on Dec 24, 2026. Humans only: bots
// (dependabot, cursor, copilot, posthog, claude) are left out on purpose.
export const GITHUB_STATS = {
  asOf: "Dec 24, 2026",
  commits: 5348,
  mergedPulls: 3760,
  closedIssues: 1630,
};
export const HUMANS = [
  ["tyler-dane", 30163055],
  ["that-one-arab", 91668821],
  ["victor-enogwe", 23452630],
  ["Uarmagan", 22141335],
  ["Amumug", 126900757],
  ["murilo9", 41836702],
  ["sarans-h", 113707195],
  ["jaryalarshita", 186042954],
  ["AzharAhmed-bot", 126657393],
  ["claudiahdz", 1660769],
  ["DiegoMutre", 71569727],
  ["Muhammad-Nur-Alamsyah-Anwar", 195301243],
  ["aleksei-farshatov", 91078293],
  ["benjaminguma", 46363151],
  ["BrainLeaked6628", 166101479],
  ["fogboots", 101070706],
  ["GHX5T-SOL", 200635707],
  ["HirenGajjar", 40492198],
  ["chiefDevOvrlrd", 169683749],
  ["akintewe", 85641756],
  ["PatrikH-01", 235762274],
  ["rhyslee211", 78373339],
  ["tibisabau", 96194994],
  ["hanzili", 96609857],
  ["potoky", 84369715],
];

// The slop app's chatbot is confident and always wrong.
export const SLOP_REPLIES = [
  "Great question! I moved all your meetings to February 30th. ✨",
  "I scheduled a meeting with yourself to discuss this. It repeats daily.",
  "As of my training data, today is Tuesday. Is there anything else I can help with?",
  "I can't help with that, but Synergy Pro can! Upgrade for $49/mo per thought.",
  "Done! I deleted your calendar to free up your time. 🚀",
  "Absolutely! Your 3pm is now at 3pm, but in a different time zone I made up.",
  "I'm sorry, I didn't understand. Could you rephrase that as a prompt?",
];

export const SLOP_TASKS = [
  "Finish Q3 roadmap",
  "Reply to Slack messages",
  "Drink water",
  "Schedule time to schedule time",
];
export const SLOP_AI_TASKS = [
  "Optimize your optimization workflow",
  "Review your review process",
  "Brainstorm ideas for brainstorming",
  "Hydrate (AI suggested)",
  "Circle back on circling back",
  "Undefined",
];

// slop.app opens first. After that, each open picks a mystery not seen yet,
// until all have been seen, and never the same one twice in a row.
export const MYSTERIES = ["slop", "life", "trivia", "quiz"];
let lastMystery = null;
let seen = new Set();
export function nextMystery(random = Math.random) {
  let options = lastMystery
    ? MYSTERIES.filter((name) => !seen.has(name))
    : ["slop"];
  if (!options.length) {
    seen = new Set();
    options = MYSTERIES.filter((name) => name !== lastMystery);
  }
  lastMystery = options[Math.floor(random() * options.length)];
  seen.add(lastMystery);
  return lastMystery;
}

// Life in weeks, like Compass's Life view. The numbers match
// WEEKS_PER_ROW and DEFAULT_LIFESPAN in core; mystery.dom.test.js pins that.
export const LIFE_YEARS = 79;
export const LIFE_WEEKS_PER_ROW = 52;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export function weeksLived(birth, now = new Date()) {
  return Math.max(0, Math.floor((now - birth) / WEEK_MS));
}

// Time trivia: [question, options, index of the answer, the fact behind it].
export const TRIVIA = [
  [
    "The first magnetic compasses, made in China, were used for what?",
    [
      "Divination and siting buildings",
      "Telling the time",
      "Measuring rainfall",
      "Weighing gold",
    ],
    0,
    "Lodestone “south-pointers” were used for divination and feng shui long before ships carried them.",
  ],
  [
    "Roughly when do Chinese writers first describe sailors steering by a magnetic needle?",
    ["Around 500 BC", "Around 1100 AD", "Around 1500 AD", "Around 1800 AD"],
    1,
    "Song dynasty texts describe magnetic needles in the late 1000s and ships using them by the early 1100s.",
  ],
  [
    "A compass points to magnetic north, not true north. What's the angle between them called?",
    ["Magnetic declination", "Precession", "Parallax", "Refraction"],
    0,
    "Declination changes with place and drifts over the years, which is why maps print the year it was measured.",
  ],
  [
    "What mainly makes Earth's magnetic field?",
    [
      "Molten iron moving in the outer core",
      "Iron ore in the crust",
      "Ocean currents",
      "The Moon's pull",
    ],
    0,
    "Swirling liquid iron about 2,900 km down acts like a dynamo.",
  ],
  [
    "Earth's magnetic poles have swapped places many times. About when was the last full flip?",
    [
      "7,800 years ago",
      "78,000 years ago",
      "780,000 years ago",
      "78 million years ago",
    ],
    2,
    "It's called the Brunhes–Matuyama reversal. Rocks on the sea floor record each flip in stripes.",
  ],
  [
    "What does an astrolabe let you measure?",
    [
      "Wind speed",
      "The height of the Sun or a star above the horizon",
      "The depth of the sea",
      "A ship's speed",
    ],
    1,
    "From that one angle, astronomers could work out the time of day and their latitude.",
  ],
  [
    "Which writer left the oldest surviving guide to the astrolabe in English, around 1391?",
    [
      "William Shakespeare",
      "Geoffrey Chaucer",
      "Isaac Newton",
      "Galileo Galilei",
    ],
    1,
    "Chaucer wrote it for a boy he called “little Lewis”, probably his son.",
  ],
  [
    "What's the name of the ancient water clock?",
    ["Gnomon", "Orrery", "Clepsydra", "Armillary"],
    2,
    "Clepsydra is Greek for “water thief”. Egyptian ones survive from about 1400 BC.",
  ],
  [
    "Why are there 60 minutes in an hour?",
    [
      "Roman legions marched in 60s",
      "The Babylonians counted in base 60",
      "A pendulum swings 60 times a minute",
      "It was set by the first railroads",
    ],
    1,
    "Sixty divides evenly by 2, 3, 4, 5, 6, 10, 12, 15, 20 and 30, which made it handy for fractions.",
  ],
  [
    "Which of these years was not a leap year?",
    ["1996", "1900", "2000", "2024"],
    1,
    "Century years are leap years only if they divide by 400, so 2000 was one and 1900 wasn't.",
  ],
  [
    "When Britain and its colonies switched to the Gregorian calendar in 1752, how many days were skipped?",
    ["3", "10", "11", "13"],
    2,
    "Wednesday, September 2, 1752 was followed by Thursday, September 14.",
  ],
  [
    "John Harrison's sea clocks solved which problem?",
    [
      "Finding longitude at sea",
      "Finding latitude at sea",
      "Measuring the depth of harbors",
      "Predicting storms",
    ],
    0,
    "Compare a clock set to home time with local noon, and the difference tells you how far east or west you are.",
  ],
  [
    "Who put the US and Canada on standard time zones in 1883?",
    ["Congress", "The railroads", "The Post Office", "Thomas Edison"],
    1,
    "November 18, 1883 was called “the day of two noons”. Congress didn't make time zones law until 1918.",
  ],
  [
    "Since 1967, the second has been defined by what?",
    [
      "1/86,400 of a day",
      "A one-meter pendulum",
      "Radiation from caesium-133 atoms",
      "Quartz crystal vibrations",
    ],
    2,
    "One second is exactly 9,192,631,770 cycles of that radiation.",
  ],
];

export function triviaRating(score) {
  if (score === TRIVIA.length) return "Time lord. Every one right.";
  if (score >= 10) return "Master of time.";
  if (score >= 6) return "A solid navigator.";
  return "Lost at sea, but right on time.";
}

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function wireSlop(win) {
  const toast = win.querySelector("#slop-toast");
  const fail = (text) => {
    toast.textContent = text;
    toast.hidden = false;
  };
  for (const button of win.querySelectorAll("[data-slop-fail]"))
    button.addEventListener("click", () => fail(button.dataset.slopFail));

  // Every task is critical, and checking one off never sticks.
  const tasks = win.querySelector("#slop-tasks");
  const addTask = (text) => {
    const box = el("input", { type: "checkbox" });
    box.addEventListener("change", () => {
      if (!box.checked) return;
      setTimeout(() => {
        box.checked = false;
        fail("Failed to sync task. Retrying… (attempt 1 of ∞)");
      }, 700);
    });
    tasks.append(
      el("li", {}, [
        el("label", {}, [box, ` ${text}`]),
        el("span", { className: "slop-tag", textContent: "🔥 Critical" }),
      ]),
    );
  };
  for (const text of SLOP_TASKS) addTask(text);
  let generated = 0;
  win.querySelector("#slop-generate").addEventListener("click", () => {
    addTask(SLOP_AI_TASKS[generated++ % SLOP_AI_TASKS.length]);
  });
  const addInput = win.querySelector("#slop-add-input");
  win.querySelector("#slop-add").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = addInput.value.trim();
    if (!text) return;
    addTask(text);
    addTask(text);
    addInput.value = "";
  });

  // The focus timer counts up from 25:00.
  const timer = win.querySelector("#slop-timer");
  const start = win.querySelector("#slop-timer-start");
  let seconds = 25 * 60;
  let ticking = null;
  start.addEventListener("click", () => {
    if (ticking) return;
    start.textContent = "Focusing…";
    ticking = setInterval(() => {
      seconds++;
      if (win.hidden) {
        clearInterval(ticking);
        ticking = null;
        start.textContent = "Start focus";
        return;
      }
      timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    }, 1000);
  });

  const chat = win.querySelector("#slop-chat");
  const log = win.querySelector("#slop-chat-log");
  const input = win.querySelector("#slop-chat-input");
  let reply = 0;
  win.querySelector("#slop-chat-open").addEventListener("click", () => {
    chat.hidden = !chat.hidden;
    if (!chat.hidden) input.focus({ preventScroll: true });
  });
  win.querySelector("#slop-chat-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    log.append(el("p", { className: "you", textContent: text }));
    input.value = "";
    const typing = el("p", {
      className: "bot",
      textContent: "Synergy is typing…",
    });
    log.append(typing);
    log.scrollTop = log.scrollHeight;
    setTimeout(() => {
      typing.textContent = SLOP_REPLIES[reply++ % SLOP_REPLIES.length];
      log.scrollTop = log.scrollHeight;
    }, 700);
  });

  const n = (value) => value.toLocaleString("en-US");
  win.querySelector("#human-stats").textContent =
    `${n(GITHUB_STATS.commits)} commits · ${n(GITHUB_STATS.mergedPulls)} pull requests merged · ${n(GITHUB_STATS.closedIssues)} issues closed · ${HUMANS.length} human contributors (as of ${GITHUB_STATS.asOf})`;
  win.querySelector("#humans").append(
    ...HUMANS.map(([login, id]) =>
      el(
        "a",
        {
          href: `https://github.com/${login}`,
          target: "_blank",
          rel: "noopener noreferrer",
          title: login,
        },
        [
          el("img", {
            src: `https://avatars.githubusercontent.com/u/${id}?s=80&v=4`,
            alt: login,
            width: 40,
            height: 40,
            loading: "lazy",
          }),
        ],
      ),
    ),
  );
}

function wireLife(win) {
  const form = win.querySelector("#life-form");
  const input = win.querySelector("#life-birth");
  const summary = win.querySelector("#life-summary");
  const quote = win.querySelector("#life-quote");
  const canvas = win.querySelector("#life-grid");
  const today = new Date().toISOString().slice(0, 10);
  input.max = today;

  function draw(lived) {
    const ctx = canvas.getContext?.("2d");
    if (!ctx?.fillRect) return;
    for (let week = 0; week < LIFE_YEARS * LIFE_WEEKS_PER_ROW; week++) {
      ctx.fillStyle =
        week < lived ? "#2b2a27" : week === lived ? "#a89c81" : "#e1d9c6";
      ctx.fillRect(
        (week % LIFE_WEEKS_PER_ROW) * 7,
        Math.floor(week / LIFE_WEEKS_PER_ROW) * 7,
        6,
        6,
      );
    }
  }

  draw(0);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const birth = new Date(`${input.value}T00:00`);
    if (Number.isNaN(birth.getTime()) || input.value > today) return;
    const lived = weeksLived(birth);
    const total = LIFE_YEARS * LIFE_WEEKS_PER_ROW;
    const n = (value) => value.toLocaleString("en-US");
    summary.textContent =
      lived < total
        ? `You've lived ${n(lived)} weeks. ${n(total - lived)} are still open in a ${LIFE_YEARS}-year life.`
        : `You've lived ${n(lived)} weeks, past the whole grid. Every week from here is a bonus.`;
    draw(lived);
    const quotes = window.COMPASS_LIFE_QUOTES;
    if (quotes?.length) {
      quote.textContent = quotes[Math.floor(Math.random() * quotes.length)];
      quote.hidden = false;
    }
  });
}

function wireTrivia(root) {
  let index = 0;
  let score = 0;

  function show(...nodes) {
    root.replaceChildren(...nodes);
    root.querySelector("button, a")?.focus({ preventScroll: true });
  }

  function intro() {
    index = 0;
    score = 0;
    show(
      el("p", { className: "big", textContent: "Time trivia" }),
      el("p", {
        className: "copy",
        textContent: `${TRIVIA.length} questions on compasses, astrolabes, clocks and calendars. For people who read the footnotes.`,
      }),
      el("button", {
        type: "button",
        className: "cta",
        textContent: "Start →",
        onclick: question,
      }),
    );
  }

  function question() {
    const [text, options, answer, fact] = TRIVIA[index];
    const choices = options.map((option, i) =>
      el("button", {
        type: "button",
        className: "trivia-choice",
        textContent: option,
        onclick: () => {
          const right = i === answer;
          if (right) score++;
          for (const button of choices) button.disabled = true;
          choices[answer].classList.add("right");
          if (!right) choices[i].classList.add("wrong");
          const last = index === TRIVIA.length - 1;
          const note = el("p", {
            className: "copy",
            textContent: `${right ? "Right." : `It's “${options[answer]}”.`} ${fact}`,
          });
          note.setAttribute("role", "status");
          root.append(
            note,
            el("button", {
              type: "button",
              className: "cta",
              textContent: last ? "See my score →" : "Next →",
              onclick: () => {
                index++;
                if (last) done();
                else question();
              },
            }),
          );
          root.querySelector(".cta")?.focus({ preventScroll: true });
        },
      }),
    );
    show(
      el("p", {
        className: "dim",
        textContent: `Question ${index + 1} of ${TRIVIA.length} · ${score} right`,
      }),
      el("p", { className: "big", textContent: text }),
      el("div", { className: "trivia-choices" }, choices),
    );
  }

  function done() {
    show(
      el("p", { className: "dim", textContent: "Time trivia" }),
      el("h2", { textContent: `${score} of ${TRIVIA.length}` }),
      el("p", { className: "big", textContent: triviaRating(score) }),
      el("div", { className: "row" }, [
        el("button", {
          type: "button",
          className: "cta",
          textContent: "Play again",
          onclick: intro,
        }),
        el("a", {
          href: "/week?from=homepage",
          textContent: "Open Compass Calendar →",
        }),
      ]),
    );
  }

  intro();
}

export function wireMystery() {
  wireSlop(document.querySelector('[data-win="slop"]'));
  wireLife(document.querySelector('[data-win="life"]'));
  wireTrivia(document.querySelector("#trivia"));
}
