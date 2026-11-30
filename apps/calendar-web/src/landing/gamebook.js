// THE MONDAY MACHINE: a branching gamebook on top of inkjs
// (https://github.com/y-lohse/inkjs, MIT), the JavaScript port of inkle's ink
// narrative engine. ink owns the story state, branching and variables; this
// file is only a terminal-style renderer with keyboard and touch input.
(() => {
  // If the engine did not load, leave the plain fallback links on screen.
  if (!window.inkjs || !window.COMPASS || !window.GAMEBOOK_STORY) return;
  const COMPASS = window.COMPASS;
  const out = document.getElementById("out");
  const choicesEl = document.getElementById("choices");
  const screen = document.getElementById("screen");
  const emailForm = document.getElementById("email-form");
  const emailInput = document.getElementById("email");
  const emailStatus = document.getElementById("email-status");
  const sendButton = document.getElementById("send");
  // Stricter than the browser's own check, which accepts "a@b".
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const emailLooksValid = () => EMAIL_PATTERN.test(emailInput.value.trim());

  let story;
  try {
    story = new window.inkjs.Compiler(window.GAMEBOOK_STORY).Compile();
  } catch {
    return;
  }
  document.getElementById("fallback").hidden = true;
  // Tell the story who is reading, so it can offer the right first choice.
  story.variablesState.returning = COMPASS.visitor.returning;
  story.variablesState.mobile = COMPASS.visitor.mobile;
  // Show the visitor's own shortcut key instead of the word "Mod".
  story.variablesState.mod = COMPASS.visitor.mod;

  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const CHAR_DELAY_MS = 14;
  // With reduced motion there is no typing effect to skip.
  for (const hint of document.querySelectorAll(".typing-hint")) {
    hint.hidden = reduceMotion;
  }
  document.getElementById("hints").hidden = false;
  let typing = false;
  let skip = reduceMotion;
  let selected = 0;
  let wantsEmailForm = false;
  let acceptsDemoKey = false;

  // A sleep that skipTyping() can cut short, so skipping feels instant.
  let wake = () => {};
  const sleep = (ms) =>
    new Promise((resolve) => {
      wake = resolve;
      setTimeout(resolve, ms);
    });
  const skipTyping = () => {
    skip = true;
    wake();
  };

  // "[[Tab]]" in the story marks a key name, shown as a keycap. Splits a line
  // into plain and key segments; odd indexes are keys.
  const KEY_MARK = /\[\[(.+?)\]\]/;
  const splitKeys = (text) => text.split(KEY_MARK);

  // Screen readers get the whole line once; the letter-by-letter copy is
  // visual only.
  // Pictures (# ART) appear whole and are hidden from screen readers: the
  // line after each one says what it shows. "[New event]" in a picture is
  // drawn as a solid block, like an event on the calendar.
  function drawArt(text) {
    const p = document.createElement("p");
    p.className = "art";
    p.setAttribute("aria-hidden", "true");
    p.append(
      ...text.split(/\[(.+?)\]/).map((part, i) =>
        i % 2
          ? Object.assign(document.createElement("mark"), {
              textContent: ` ${part} `,
            })
          : part,
      ),
    );
    out.append(p);
  }

  async function typeLine(text) {
    const segments = splitKeys(text);
    const p = document.createElement(text === "COMPASS CALENDAR" ? "h1" : "p");
    const spoken = Object.assign(document.createElement("span"), {
      className: "sr-only",
      textContent: segments.join(""),
    });
    const typed = document.createElement("span");
    typed.setAttribute("aria-hidden", "true");
    p.append(spoken, typed);
    out.append(p);
    const parts = segments
      .map((segment, i) => {
        const el = document.createElement(i % 2 ? "kbd" : "span");
        return { el, text: segment };
      })
      .filter((part) => part.text);
    for (const part of parts) {
      typed.append(part.el);
      for (const char of part.text) {
        if (skip) break;
        part.el.textContent += char;
        screen.scrollTop = screen.scrollHeight;
        await sleep(CHAR_DELAY_MS);
      }
      part.el.textContent = part.text;
    }
  }

  function applyTags(tags) {
    for (const tag of tags) {
      const [name, value] = tag.split(":").map((part) => part.trim());
      if (name === "CLEAR") out.replaceChildren();
      if (name === "LINK") COMPASS.open(value);
      if (name === "LAUNCH") window.location.assign(COMPASS.appUrl);
      if (name === "SIGNIN") window.location.assign(COMPASS.signInUrl);
      if (name === "SIGNUP") {
        window.dispatchEvent(new Event("compass:homepage-signup"));
        window.location.assign(COMPASS.signupUrl);
      }
      if (name === "DEMO") acceptsDemoKey = true;
      if (name === "COPY") COMPASS.copyAppLink();
      if (name === "EMAIL") wantsEmailForm = true;
    }
  }

  function select(next) {
    const buttons = [...choicesEl.children];
    if (buttons.length === 0) return;
    selected = (next + buttons.length) % buttons.length;
    buttons.forEach((button, i) => {
      button.classList.toggle("selected", i === selected);
    });
    buttons[selected].scrollIntoView({ block: "nearest" });
  }

  function choose(index) {
    if (typing || index >= story.currentChoices.length) return;
    out.append(
      Object.assign(document.createElement("p"), {
        className: "dim",
        textContent: `> ${story.currentChoices[index].text}`,
      }),
    );
    story.ChooseChoiceIndex(index);
    advance();
  }

  // Jump to a scene from outside the story (header links, the email form).
  // Waits for any screen that is still typing so two never run at once.
  let screenDone = Promise.resolve();
  function goTo(scene) {
    skipTyping();
    screenDone.then(() => {
      story.ChoosePathString(scene);
      advance();
    });
  }

  function advance() {
    screenDone = renderScreen();
    return screenDone;
  }

  async function renderScreen() {
    const restoreFocus = choicesEl.contains(document.activeElement);
    typing = true;
    skip = reduceMotion;
    choicesEl.replaceChildren();
    wantsEmailForm = false;
    acceptsDemoKey = false;
    emailForm.hidden = true;
    while (story.canContinue) {
      const text = story.Continue().trim();
      applyTags(story.currentTags);
      if (!text) continue;
      if (story.currentTags.includes("ART")) drawArt(text);
      else await typeLine(text);
    }
    typing = false;
    choicesEl.replaceChildren(
      ...story.currentChoices.map((choice, i) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "key";
        // The number is a keyboard shortcut, so touch devices do not show it.
        const number = document.createElement("span");
        number.className = "keys-only";
        number.textContent = `${i + 1}. `;
        button.append(number, choice.text);
        button.addEventListener("click", () => choose(i));
        // Keep the selection bar on whichever choice has keyboard focus.
        button.addEventListener("focus", () => select(i));
        return button;
      }),
    );
    select(0);
    if (restoreFocus && !wantsEmailForm) choicesEl.firstElementChild?.focus();
    if (wantsEmailForm) {
      emailStatus.textContent = "";
      emailForm.hidden = false;
      updateSendButton();
      emailInput.focus();
    }
    screen.scrollTop = screen.scrollHeight;
  }

  function updateSendButton() {
    sendButton.classList.toggle("ready", emailLooksValid());
  }
  emailInput.addEventListener("input", () => {
    emailStatus.textContent = "";
    updateSendButton();
  });

  emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sendButton.disabled) return;
    if (!emailLooksValid()) {
      emailStatus.textContent =
        "Enter a full email address, like you@example.com.";
      emailInput.focus();
      return;
    }
    sendButton.disabled = true;
    sendButton.textContent = "Sending...";
    emailStatus.textContent = "";
    const updates = new FormData(emailForm).has("updates");
    const sent = await COMPASS.emailMeTheLink(emailInput.value.trim(), updates);
    sendButton.disabled = false;
    sendButton.textContent = "Send me the link";
    if (!sent) {
      emailStatus.textContent =
        "That did not go through. Check the address and try again.";
      return;
    }
    emailForm.reset();
    if (updates && !sent.updatesSubscribed) {
      emailStatus.textContent =
        "The desktop link is on its way. We could not subscribe you to updates.";
    } else {
      goTo("email_sent");
    }
  });

  // On a phone the header links would drop the visitor into the desktop app.
  // Send them through the same handoff the in-game choices use.
  if (COMPASS.visitor.mobile) {
    for (const link of document.querySelectorAll("[data-app], [data-signin]")) {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        goTo("on_a_phone");
      });
    }
  }

  // Coming back with the browser's Back button restores a finished screen
  // with no choices left. Start over instead.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) window.location.reload();
  });

  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing)
      return;
    if (emailForm.contains(event.target)) return;
    if (typing) {
      // Tab, or any other key, shows the rest of this screen at once. Once
      // the text is up, Tab moves focus as usual.
      if (event.key === "Tab") event.preventDefault();
      skipTyping();
      return;
    }
    const key = event.key.toLowerCase();
    if (key === "c" && acceptsDemoKey) choose(0);
    else if (["arrowdown", "j", "arrowup", "k"].includes(key)) {
      select(selected + (key === "arrowdown" || key === "j" ? 1 : -1));
      if (choicesEl.contains(event.target))
        choicesEl.children[selected]?.focus();
    } else if (key === "enter" || key === " ") {
      // A focused link or button handles Enter and Space itself. Acting
      // here too would pick the highlighted choice on top of it.
      if (event.target.closest?.("a, button, input")) return;
      choose(selected);
    } else if (/^[1-9]$/.test(key)) choose(Number(key) - 1);
    else return;
    event.preventDefault();
  });

  // Tapping the text while it types skips ahead, same as any key.
  screen.addEventListener("pointerdown", () => {
    if (typing) skipTyping();
  });

  advance();
})();
