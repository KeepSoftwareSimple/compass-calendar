// The desktop's mystery box: a slop app and the productivity archetype quiz.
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

export const SLOP_ERRORS = [
  "Uncaught TypeError: Cannot read properties of undefined (reading 'calendar')",
  "Error 500: The AI is thinking. Please regenerate.",
  "Warning: {{signup_flow}} not found",
  "Something went wrong. As an AI, I can't tell you what.",
];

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

const article = (word) => (/^[AEIOU]/.test(word) ? "an" : "a");

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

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
          href: "/week?from=productivity_quiz",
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
  let errors = 0;
  const toast = win.querySelector("#slop-toast");
  for (const button of win.querySelectorAll("[data-slop-break]"))
    button.addEventListener("click", () => {
      toast.textContent = SLOP_ERRORS[errors++ % SLOP_ERRORS.length];
      toast.hidden = false;
      button.textContent = `${button.textContent.replace(/ →$/, "")} free →`;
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

export function wireMystery(openWindow) {
  for (const button of document.querySelectorAll("[data-mystery]"))
    button.addEventListener("click", () => openWindow(button.dataset.mystery));
  wireSlop(document.querySelector('[data-win="slop"]'));
  wireQuiz(document.querySelector("#quiz"));
}
