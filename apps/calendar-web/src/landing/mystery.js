// The desktop's mystery box: a slop app, plus a link to the quizzes.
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

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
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
}
