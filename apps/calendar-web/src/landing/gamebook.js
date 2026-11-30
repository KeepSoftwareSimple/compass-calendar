(() => {
  if (!window.inkjs || !window.COMPASS || !window.GAMEBOOK_STORY) return;

  let story;
  try {
    story = new window.inkjs.Compiler(window.GAMEBOOK_STORY).Compile();
  } catch {
    return;
  }

  const tour = document.getElementById("tour");
  const out = document.getElementById("out");
  const choices = document.getElementById("choices");
  const summary = tour.querySelector("summary");
  const finish = document.createElement("a");
  finish.textContent = "Source on GitHub";
  finish.href = document.querySelector("footer a").href;
  story.variablesState.mod = window.COMPASS.mod;

  function choose(index) {
    if (!story.currentChoices[index]) return;
    story.ChooseChoiceIndex(index);
    render();
    choices.querySelector("button")?.focus();
  }

  function render() {
    out.replaceChildren();
    let finished = false;
    while (story.canContinue) {
      const text = story.Continue().trim();
      finished ||= story.currentTags.includes("FINISH");
      if (!text) continue;
      const line = document.createElement("p");
      text.split(/\[\[(.+?)\]\]/).forEach((segment, i) => {
        if (i % 2 === 0) {
          line.append(segment);
        } else {
          const key = document.createElement("kbd");
          key.textContent = segment;
          line.append(key);
        }
      });
      out.append(line);
    }

    choices.replaceChildren();
    for (const [index, choice] of story.currentChoices.entries()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "key";
      const shortcut = document.createElement("span");
      shortcut.className = "keys-only";
      shortcut.textContent = `${index + 1}. `;
      button.append(shortcut, choice.text);
      button.addEventListener("click", () => choose(index));
      choices.append(button);
    }

    if (finished) {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "key";
      close.textContent = "Close tour";
      close.addEventListener("click", () => {
        tour.open = false;
        summary.focus();
      });
      choices.append(close, finish);
    }
  }

  tour.addEventListener("keydown", (event) => {
    if (!tour.open || event.metaKey || event.ctrlKey || event.altKey) return;
    const buttons = [...choices.querySelectorAll("button")];
    const current = buttons.indexOf(event.target);
    if (
      /^[1-9]$/.test(event.key) &&
      story.currentChoices[Number(event.key) - 1]
    ) {
      buttons[Number(event.key) - 1].click();
    } else if (event.key === "ArrowDown") {
      buttons[(current + 1) % buttons.length]?.focus();
    } else if (event.key === "ArrowUp") {
      buttons[current <= 0 ? buttons.length - 1 : current - 1]?.focus();
    } else {
      return;
    }
    event.preventDefault();
  });
  document.getElementById("hints").hidden = false;
  render();
  tour.hidden = false;
})();
