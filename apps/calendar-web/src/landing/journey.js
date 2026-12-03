// The browser demo only accepts its own commands. No command executes on a server.
(() => {
  const params = new URLSearchParams(window.location.search);
  for (const link of document.querySelectorAll("[data-calendar-link]")) {
    const url = new URL(link.href);
    for (const [key, value] of params) {
      if (key.startsWith("utm_")) url.searchParams.set(key, value);
    }
    link.href = url.href;
  }

  const form = document.getElementById("prompt");
  const input = document.getElementById("command");
  const transcript = document.getElementById("transcript");
  const draft = document.getElementById("draft-row");
  const weekDraft = document.getElementById("week-draft");
  const example = document.getElementById("try-shortcut");
  const history = [];
  let cursor = 0;
  let unfinished = "";
  let tracked = false;

  function print(value, className = "") {
    const line = document.createElement("p");
    line.className = className;
    line.textContent = value;
    transcript.append(line);
    while (transcript.childElementCount > 18) {
      transcript.firstElementChild.remove();
    }
    transcript.scrollTop = transcript.scrollHeight;
  }

  function run(raw) {
    const command = raw.trim().toLowerCase();
    if (!command) return;
    if (history.at(-1) !== raw) history.push(raw);
    if (history.length > 20) history.shift();
    cursor = history.length;
    unfinished = "";
    input.value = "";

    if (command === "clear") {
      draft.hidden = true;
      weekDraft.hidden = true;
      transcript.replaceChildren();
      return;
    }
    print(`~ $ ${raw}`, "echo");
    switch (command) {
      case "1130":
        draft.hidden = false;
        weekDraft.hidden = false;
        print("11:30 AM: event draft opened. Nothing saved.", "ok");
        if (!tracked) {
          tracked = true;
          window.dispatchEvent(new Event("compass:homepage-demo-completed"));
        }
        break;
      case "help":
        print(
          "1130   open the 11:30 AM demo draft\nclear  reset the demo\nopen   open Compass Calendar",
        );
        break;
      case "open":
        document.getElementById("open-calendar").click();
        break;
      default:
        print(
          `compass: unknown command: ${raw}\nType help for available commands.`,
        );
    }
  }

  const hasDesktopPointer = window.matchMedia(
    "(hover: hover) and (pointer: fine)",
  );
  form.hidden = false;
  example.hidden = false;
  if (hasDesktopPointer.matches && document.activeElement === document.body) {
    input.focus({ preventScroll: true });
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run(input.value);
    input.focus({ preventScroll: true });
  });
  example.addEventListener("click", () => {
    run("1130");
    // Do not summon the phone's keyboard when someone chose the tap path.
    if (hasDesktopPointer.matches) {
      input.focus({ preventScroll: true });
    }
  });
  input.addEventListener("keydown", (event) => {
    if (!["ArrowUp", "ArrowDown"].includes(event.key) || history.length === 0)
      return;
    event.preventDefault();
    if (cursor === history.length) unfinished = input.value;
    cursor = Math.max(
      0,
      Math.min(history.length, cursor + (event.key === "ArrowUp" ? -1 : 1)),
    );
    input.value = history[cursor] ?? unfinished;
    input.setSelectionRange(input.value.length, input.value.length);
  });

  const reminder = document.getElementById("desktop-reminder");
  const emailForm = document.getElementById("email-form");
  const email = document.getElementById("email");
  const send = document.getElementById("send");
  const emailStatus = document.getElementById("email-status");
  reminder.hidden = false;
  emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    emailStatus.textContent = "Sending…";
    try {
      const response = await fetch(
        `${window.COMPASS_API_BASEURL ?? "/api"}/landing/desktop-reminder`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.value.trim(),
            updates: new FormData(emailForm).has("updates"),
          }),
        },
      );
      if (!response.ok || !(await response.json()).ok) throw new Error();
      emailForm.reset();
      emailStatus.textContent = "Check your inbox for the Compass link.";
    } catch {
      emailStatus.textContent = "Couldn’t send the link. Please try again.";
    } finally {
      send.disabled = false;
    }
  });
})();
