// The desktop's mystery box: each open goes straight to one mystery, a
// vibe-coded productivity app or the quizzes.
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

// slop.app opens first. After that, each open picks another mystery.
export const MYSTERIES = ["slop", "quiz"];
let lastMystery = null;
export function nextMystery(random = Math.random) {
  const options = lastMystery
    ? MYSTERIES.filter((name) => name !== lastMystery)
    : ["slop"];
  lastMystery = options[Math.floor(random() * options.length)];
  return lastMystery;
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

export function wireMystery() {
  wireSlop(document.querySelector('[data-win="slop"]'));
}
