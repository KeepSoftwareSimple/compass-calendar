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
export const MYSTERIES = ["slop", "life", "trivia", "quiz", "missing-hour"];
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

// Every mystery has its own link, so people can share the one they found.
export function mysteryLink(name, origin = window.location.origin) {
  return `${origin}/?mystery=${name}`;
}
export function mysteryFromUrl(search = window.location.search) {
  const name = new URLSearchParams(search).get("mystery");
  return MYSTERIES.includes(name) ? name : null;
}

// The missing hour. US clocks spring forward at 2:00 AM on the second Sunday
// of March and fall back at 2:00 AM on the first Sunday of November.
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
function nthSunday(year, month, n) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + 7 * (n - 1);
}
// The same instants in New York time, for zones that never change clocks.
function usChanges(year) {
  return [
    {
      at: new Date(Date.UTC(year, 2, nthSunday(year, 2, 2), 7)),
      forward: true,
    },
    {
      at: new Date(Date.UTC(year, 10, nthSunday(year, 10, 1), 6)),
      forward: false,
    },
  ];
}
// The next US spring forward, as the calendar day it happens on.
export function nextSpringForward(now = new Date()) {
  const year = now.getFullYear();
  const day = (y) => new Date(y, 2, nthSunday(y, 2, 2));
  return now < usChanges(year)[0].at ? day(year) : day(year + 1);
}
// The next clock change where the visitor is. `local` is false when their zone
// keeps one clock all year, and the answer is the next US change instead.
export function nextClockChange(now = new Date()) {
  const start = Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS;
  const offset = (t) => new Date(t).getTimezoneOffset();
  const base = offset(start);
  for (let t = start + HOUR_MS; t < start + 400 * DAY_MS; t += HOUR_MS) {
    if (offset(t) === base) continue;
    let [lo, hi] = [t - HOUR_MS, t];
    while (hi - lo > MINUTE_MS) {
      const mid = lo + Math.floor((hi - lo) / 2 / MINUTE_MS) * MINUTE_MS;
      if (offset(mid) === base) lo = mid;
      else hi = mid;
    }
    return { at: new Date(hi), forward: offset(hi) < base, local: true };
  }
  const year = now.getUTCFullYear();
  const next = [...usChanges(year), ...usChanges(year + 1)].find(
    (change) => change.at > now,
  );
  return { ...next, local: false };
}
export function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n) => String(n).padStart(2, "0");
  return `${Math.floor(s / 86400)}d ${pad(Math.floor(s / 3600) % 24)}h ${pad(Math.floor(s / 60) % 60)}m ${pad(s % 60)}s`;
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

// Productivity archetype quiz, from the old static site. Each yes adds a
// point to its archetype; a tie goes to the first archetype in ARCHETYPES.
export const ARCHETYPES = ["Workhorse", "Sprinter", "Optimizer", "Visionary"];
export const QUESTIONS = [
  [
    "Do you consistently complete your daily task list without distractions?",
    "Workhorse",
  ],
  ["Do you prefer sticking to a set routine every workday?", "Workhorse"],
  ["Do you often volunteer for additional work or projects?", "Workhorse"],
  ["Do you feel most productive working in short, intense bursts?", "Sprinter"],
  ["Do you often take regular breaks between tasks to recharge?", "Sprinter"],
  [
    "Do you find your energy peaks for short periods during the day?",
    "Sprinter",
  ],
  ["Do you prefer to batch similar tasks together to save time?", "Optimizer"],
  [
    "Do you often review and adjust your workflow for better results?",
    "Optimizer",
  ],
  [
    "Do you allocate specific time blocks for different tasks in your calendar?",
    "Optimizer",
  ],
  ["Do you regularly review and adjust your weekly goals?", "Visionary"],
  [
    "Do you prefer to plan your projects in advance rather than improvise as you go?",
    "Visionary",
  ],
];

export function scoreQuiz(answers) {
  const scores = Object.fromEntries(ARCHETYPES.map((a) => [a, 0]));
  answers.forEach((yes, i) => {
    if (yes && QUESTIONS[i]) scores[QUESTIONS[i][1]]++;
  });
  const best = Math.max(...Object.values(scores));
  return ARCHETYPES.find((a) => scores[a] === best);
}

export const RESULTS = {
  Workhorse: {
    quote:
      "“Amateurs wait for inspiration. The rest of us just get up and go to work.” (Stephen King)",
    overview:
      "You show up every single day, no excuses. You believe in the power of volume and persistence, and your consistency outlasts everyone. You thrive on routine and steady momentum.",
    strengths: [
      "Unmatched consistency and follow-through",
      "Learns difficult skills through repetition",
      "Strong habits and accountability systems",
      "Driven by commitment, not mood",
      "Compounds small daily wins without losing steam",
    ],
    pitfalls: [
      "Mistaking inputs for outcomes: hours worked aren't results",
      "Burnout from never resting or celebrating",
      "Resisting a smart pivot because “this is the plan”",
    ],
    tips: [
      "Track results (revenue, fitness), not just hours worked",
      "Schedule a lighter week every 8 to 10 weeks",
      "Batch similar tasks together",
      "Celebrate wins that came from easy work but had a big impact",
    ],
    compass: [
      "Hold a weekly review to make sure your effort still points at the right targets",
      "Use the day view to line up tasks, then knock them down one by one",
      "Drag week and month tasks onto the calendar when you're ready to commit",
    ],
  },
  Sprinter: {
    quote:
      "“You don't have to be great to start, but you have to start to be great.” (Zig Ziglar)",
    overview:
      "You make magic in short, intense windows of flow. You may have built this style around an unpredictable schedule, and you've learned to get a lot done when a window opens.",
    strengths: [
      "Can 10x normal output when the stars align",
      "Does your most creative work under pressure",
      "Finds creative fixes for problems that stumped others",
      "Adapts to unpredictable schedules",
    ],
    pitfalls: [
      "Long gaps between sprints that kill momentum",
      "Dismissing structure entirely",
      "Burnout from sprinting without recovery",
      "All or nothing thinking: 20 minutes still counts",
    ],
    tips: [
      "Use time blocks or 25-minute sprints to structure your day",
      "Make deadlines real with a public commitment",
      "Plan downtime between sprints",
      "Keep a rule: never go 2 days without 15 minutes on your key work",
    ],
    compass: [
      "Set up recurring time blocks for your sprint sessions",
      "Schedule deep work for the hours your energy peaks",
      "Use the day view to line up tasks, then knock them down",
    ],
  },
  Optimizer: {
    quote:
      "“Perfection is achieved, not when there is nothing more to add, but when there is nothing left to take away.” (Antoine de Saint-Exupéry)",
    overview:
      "You want to work smarter, not harder. You thrive on refining systems and finding better tools, shortcuts and workflows. Shaving 5 minutes off a recurring task makes your day.",
    strengths: [
      "Knows small changes can 10x your output",
      "Quick to adopt tools that actually work",
      "Curious and experimental",
      "Spots waste and bottlenecks others miss",
      "Builds systems others can follow",
    ],
    pitfalls: [
      "Endless tweaking instead of making",
      "Over-optimizing: not every 1% is worth the time",
      "Switching tools before the current one has a chance",
    ],
    tips: [
      "Time-box your optimizing (say, 90 minutes on the first Friday of the month)",
      "Use the 80/20 rule ruthlessly",
      "Keep an experiments log so you know what actually helped",
    ],
    compass: [
      "Drag week and month tasks onto the calendar when you're ready to commit",
      "Keep only the tasks you'll really do in your week and month lists",
      "Tag events to see where your time goes",
    ],
  },
  Visionary: {
    quote:
      "“A vision without a plan is just a dream. A plan without a vision is just drudgery. But a vision with a plan can change the world.”",
    overview:
      "You see the big picture and map out ambitious goals. You work best when today's tasks connect to this year's vision, and your clarity inspires the people around you.",
    strengths: [
      "Sees where things are headed",
      "Natural leader and strategic thinker",
      "Comfortable with ambiguity and bold bets",
      "Excellent at prioritizing",
    ],
    pitfalls: [
      "Slow to start the nitty-gritty work",
      "Underestimating how hard execution is",
      "Changing direction when early signals are messy",
      "Living so far in the future that you miss today",
    ],
    tips: [
      "Break every 90-day goal into weekly milestones",
      "Hold a monthly reality check with a detail-minded friend",
      "Keep the vision visible with a big calendar or a life view",
    ],
    compass: [
      "Keep your why visible every day with the reminder note",
      "Put quarterly milestones in your month list",
      "Schedule execution blocks where you're not allowed to strategize",
    ],
  },
};

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const article = (word) => (/^[AEIOU]/.test(word) ? "an" : "a");

function list(title, items) {
  return el("section", {}, [
    el("h3", { textContent: title }),
    el(
      "ul",
      {},
      items.map((item) => el("li", { textContent: item })),
    ),
  ]);
}

function wireQuiz(root) {
  let answers = [];
  let index = 0;

  function show(...nodes) {
    root.replaceChildren(...nodes);
    root.querySelector("button, a")?.focus({ preventScroll: true });
  }

  function intro() {
    show(
      el("p", { className: "big", textContent: "Productivity Archetype Quiz" }),
      el("p", {
        className: "copy",
        textContent:
          "Answer 11 yes or no questions to find out if you're a Workhorse, Sprinter, Optimizer or Visionary, with tips for your work style.",
      }),
      el("button", {
        type: "button",
        className: "cta",
        textContent: "Find my archetype →",
        onclick: () => {
          answers = [];
          index = 0;
          question();
        },
      }),
    );
  }

  function answer(yes) {
    answers[index] = yes;
    if (index < QUESTIONS.length - 1) {
      index++;
      question();
    } else {
      result(scoreQuiz(answers));
    }
  }

  function question() {
    const buttons = el("div", { className: "row quiz-answers" }, [
      el("button", {
        type: "button",
        className: "cta",
        onclick: () => answer(true),
        innerHTML: 'Yes <span class="kc">Y</span>',
      }),
      el("button", {
        type: "button",
        className: "cta quiet",
        onclick: () => answer(false),
        innerHTML: 'No <span class="kc">N</span>',
      }),
    ]);
    const nodes = [
      el("p", {
        className: "dim",
        textContent: `Question ${index + 1} of ${QUESTIONS.length}`,
      }),
      el("progress", { max: QUESTIONS.length, value: index }),
      el("p", { className: "big", textContent: QUESTIONS[index][0] }),
      buttons,
    ];
    if (index > 0)
      nodes.push(
        el("button", {
          type: "button",
          className: "link-btn",
          textContent: "← Back",
          onclick: () => {
            index--;
            question();
          },
        }),
      );
    show(...nodes);
  }

  function result(archetype) {
    const r = RESULTS[archetype];
    show(
      el("p", { className: "dim", textContent: "Your productivity archetype" }),
      el("h2", { textContent: `You're ${article(archetype)} ${archetype}!` }),
      el("p", { className: "copy quiz-quote", textContent: r.quote }),
      el("p", { className: "copy", textContent: r.overview }),
      list("Strengths", r.strengths),
      list("Pitfalls to avoid", r.pitfalls),
      list("Tips", r.tips),
      list(`Compass for ${article(archetype)} ${archetype}`, r.compass),
      el("div", { className: "row" }, [
        el("a", {
          className: "cta",
          href: "/week?from=homepage",
          textContent: "Open calendar →",
        }),
        el("button", {
          type: "button",
          className: "link-btn",
          textContent: "Take it again",
          onclick: intro,
        }),
      ]),
    );
  }

  // Y and N answer while a question shows.
  document.addEventListener("keydown", (event) => {
    if (
      root.closest("[data-win]").hidden ||
      !root.querySelector(".quiz-answers")
    )
      return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest?.("input, textarea")) return;
    const key = event.key.toLowerCase();
    if (key === "y" || key === "n") {
      event.preventDefault();
      answer(key === "y");
    }
  });

  intro();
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

// X's own embed script. It shows each post the way X requires (author, logo,
// links, edits) and skips deleted ones. Loaded only once someone opens the
// window, so other visitors never contact X.
const X_WIDGETS = "https://platform.x.com/widgets.js";
let widgets;
function loadXWidgets() {
  widgets ??= new Promise((resolve, reject) => {
    const script = el("script", { src: X_WIDGETS, async: true });
    script.onload = () => window.twttr.ready(resolve);
    script.onerror = () => {
      widgets = undefined;
      script.remove();
      reject(new Error("X embeds didn't load"));
    };
    document.head.append(script);
  });
  return widgets;
}

// Posts on X that mention @CompassCalendar. The backend asks X every two
// minutes; this window asks the backend every 30 seconds while it's open, so a
// new post shows up within a few minutes.
const POSTS_REFRESH_MS = 30_000;
async function wirePosts(win, apiBase, loadWidgets) {
  const list = win.querySelector("#posts-list");
  const items = new Map();
  const gone = new Set();
  const empty = el("li", {
    className: "dim",
    textContent: "No posts yet. Be the first.",
  });
  let posts = [];
  const load = async () => {
    const response = await fetch(`${apiBase}/public/x-mentions`);
    if (!response.ok) throw new Error(`x-mentions ${response.status}`);
    return response.json();
  };
  const embed = async (id, item) => {
    try {
      const x = await loadWidgets();
      const post = await x.widgets.createTweet(id, item, { dnt: true });
      if (post) {
        item.querySelector("a")?.remove();
        return;
      }
      // Deleted or made private on X.
      gone.add(id);
      items.delete(id);
      render();
    } catch {
      // The plain link stays, and the next refresh tries again.
      items.delete(id);
    }
  };
  const render = () => {
    const ids = posts.map((post) => post.id).filter((id) => !gone.has(id));
    const added = ids.filter((id) => !items.has(id));
    for (const id of added) {
      items.set(
        id,
        el("li", {}, [
          el("a", {
            href: `https://x.com/i/web/status/${id}`,
            target: "_blank",
            rel: "noopener noreferrer",
            textContent: "View on X ↗",
          }),
        ]),
      );
    }
    // Moving an embed reloads it, so touch only what changed.
    const wanted = ids.length ? ids.map((id) => items.get(id)) : [empty];
    for (const child of [...list.children])
      if (!wanted.includes(child)) child.remove();
    wanted.forEach((item, i) => {
      if (list.children[i] !== item)
        list.insertBefore(item, list.children[i] ?? null);
    });
    for (const id of added) void embed(id, items.get(id));
  };
  let feed;
  try {
    feed = await load();
  } catch {
    return;
  }
  if (!feed?.enabled) return;
  MYSTERIES.push("posts");
  posts = feed.posts ?? [];
  const show = () => {
    if (!win.hidden) render();
  };
  show();
  new MutationObserver(show).observe(win, { attributeFilter: ["hidden"] });
  const timer = setInterval(() => {
    if (win.hidden) return;
    load()
      .then((next) => {
        posts = next.posts ?? [];
        show();
      })
      .catch(() => {});
  }, POSTS_REFRESH_MS);
  timer.unref?.();
}

const GLITCH_MS = 700;
const GLITCH_CHARS = "#%&@$?!/\\|<>01";
function wireMissingHour(win) {
  const day = nextSpringForward();
  const dayText = day.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const shortDay = day.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
  });
  win.querySelector("#hour-day").textContent = dayText;
  const slot = win.querySelector("#hour-slot");
  const status = win.querySelector("#hour-status");
  const explain = win.querySelector("#hour-explain");
  const clock = win.querySelector("#hour-countdown");
  const next = win.querySelector("#hour-next");
  win.querySelector("#hour-skipped").textContent =
    `2:30 AM never happens on ${shortDay}. At 2:00 AM, clocks in most of the US jump straight to 3:00 AM, so the whole hour from 2:00 to 3:00 is skipped. A booking page that offers it has a bug. Compass booking pages skip it for you.`;

  function tick() {
    if (!clock.isConnected) return clearInterval(timer);
    const change = nextClockChange();
    clock.textContent = countdown(change.at - Date.now());
    const when = change.at.toLocaleString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      ...(change.local ? {} : { timeZone: "America/New_York" }),
    });
    next.textContent = change.local
      ? change.forward
        ? `Your clocks jump ahead an hour on ${when}.`
        : `Your clocks fall back an hour on ${when}, so one hour happens twice.`
      : `Your clocks stay put all year. The US ${change.forward ? "springs forward" : "falls back"} on ${when}.`;
  }
  let timer;

  slot.addEventListener("click", () => {
    if (slot.disabled) return;
    slot.disabled = true;
    slot.classList.add("glitch");
    status.textContent = "Saving…";
    const scramble = setInterval(() => {
      slot.textContent = [...slot.textContent]
        .map((c) =>
          c === " " || Math.random() < 0.5
            ? c
            : GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)],
        )
        .join("");
    }, 60);
    setTimeout(() => {
      clearInterval(scramble);
      slot.classList.remove("glitch");
      slot.classList.add("wrong");
      slot.textContent = "2:30 AM";
      status.textContent = `Couldn't save. 2:30 AM on ${shortDay} doesn't exist.`;
      explain.hidden = false;
      tick();
      timer = setInterval(tick, 1000);
      timer.unref?.();
    }, GLITCH_MS);
  });
}

// A "Copy link" button in every mystery, for /?mystery=<name>.
function wireShareLinks() {
  for (const name of MYSTERIES) {
    const win = document.querySelector(`[data-win="${name}"]`);
    if (!win) continue;
    const note = el("span", { className: "small dim" });
    note.setAttribute("aria-live", "polite");
    const button = el("button", {
      type: "button",
      className: "link-btn share-link",
      textContent: "Copy link to this mystery",
      onclick: async () => {
        const link = mysteryLink(name);
        try {
          await navigator.clipboard.writeText(link);
          note.textContent = "Copied. Send it to someone.";
        } catch {
          note.textContent = link;
        }
      },
    });
    win.append(el("div", { className: "row share-row" }, [button, note]));
  }
}

export function wireMystery(apiBase = "/api", loadWidgets = loadXWidgets) {
  wireShareLinks();
  wireMissingHour(document.querySelector('[data-win="missing-hour"]'));
  wireQuiz(document.querySelector("#quiz"));
  const posts = document.querySelector('[data-win="posts"]');
  if (posts) void wirePosts(posts, apiBase, loadWidgets);
  wireSlop(document.querySelector('[data-win="slop"]'));
  wireLife(document.querySelector('[data-win="life"]'));
  wireTrivia(document.querySelector("#trivia"));
}
