// Landing-page interactions are progressive enhancements to the static hero.
(() => {
  const params = new URLSearchParams(window.location.search);
  for (const link of document.querySelectorAll("[data-calendar-link]")) {
    const url = new URL(link.href);
    for (const [key, value] of params) {
      if (key.startsWith("utm_")) url.searchParams.set(key, value);
    }
    link.href = url.href;
  }

  const command = document.getElementById("make-time");
  const label = document.getElementById("command-label");
  const key = document.getElementById("command-key");
  const arrow = document.getElementById("command-arrow");
  const task = document.getElementById("draft-task");
  const block = document.getElementById("draft-block");
  const taskStatus = document.getElementById("task-label");
  const output = document.getElementById("demo-output");
  const replay = document.getElementById("replay");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let scheduled = false;

  command.hidden = false;
  command.addEventListener("click", async () => {
    if (scheduled) return;
    scheduled = true;
    command.setAttribute("aria-disabled", "true");
    const from = task.getBoundingClientRect();
    const flyer = task.cloneNode(true);
    flyer.removeAttribute("id");
    block.hidden = false;
    task.hidden = true;
    taskStatus.textContent = "All tasks scheduled";

    if (!reduceMotion.matches && typeof flyer.animate === "function") {
      const to = block.getBoundingClientRect();
      block.classList.add("arriving");
      flyer.classList.add("flying-task");
      flyer.setAttribute("aria-hidden", "true");
      Object.assign(flyer.style, {
        left: `${from.left}px`,
        top: `${from.top}px`,
      });
      document.body.append(flyer);
      try {
        await flyer.animate(
          [
            { transform: "translate(0, 0)", opacity: 1 },
            {
              transform: `translate(${to.left - from.left}px, ${to.top - from.top}px)`,
              opacity: 0.1,
            },
          ],
          { duration: 360, easing: "cubic-bezier(.2,.75,.25,1)" },
        ).finished;
      } catch {
        // An interrupted animation must still reveal the scheduled task.
      } finally {
        flyer.remove();
        block.classList.remove("arriving");
      }
    }

    arrow.textContent = "✓";
    label.textContent = "Time reserved";
    key.hidden = true;
    output.textContent = "Thursday, 10–11 AM. Time to write.";
    replay.hidden = false;
    window.dispatchEvent(new Event("compass:homepage-demo-completed"));
  });

  replay.addEventListener("click", () => {
    scheduled = false;
    block.hidden = true;
    task.hidden = false;
    taskStatus.textContent = "Unscheduled";
    output.textContent = "";
    command.removeAttribute("aria-disabled");
    arrow.textContent = "›";
    label.textContent = "Make time to write";
    key.hidden = false;
    command.focus();
    replay.hidden = true;
  });

  const reminder = document.getElementById("desktop-reminder");
  const form = document.getElementById("email-form");
  const email = document.getElementById("email");
  const send = document.getElementById("send");
  const emailStatus = document.getElementById("email-status");
  reminder.hidden = false;
  form.addEventListener("submit", async (event) => {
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
            updates: new FormData(form).has("updates"),
          }),
        },
      );
      if (!response.ok || !(await response.json()).ok) throw new Error();
      form.reset();
      emailStatus.textContent = "Check your inbox for the Compass link.";
    } catch {
      emailStatus.textContent = "Couldn’t send the link. Please try again.";
    } finally {
      send.disabled = false;
    }
  });
})();
