(() => {
  const params = new URLSearchParams(window.location.search);
  const mobile =
    params.has("mobile") ||
    (window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 768);
  document.documentElement.toggleAttribute("data-mobile", mobile);

  let returning = params.has("returning");
  try {
    returning ||=
      JSON.parse(localStorage.getItem("compass.auth"))?.hasAuthenticated ===
      true;
  } catch {
    // Storage can be unavailable in private browsing.
  }

  const returningLink = document.querySelector("[data-returning]");
  const signInLink = document.querySelector("[data-signin]");
  const signupLink = document.querySelector("[data-signup]");
  const guestLink = document.querySelector("[data-guest]");
  if (returning) {
    returningLink.hidden = false;
    signInLink.hidden = true;
    signupLink.hidden = true;
    guestLink.textContent = "Open my calendar";
    guestLink.href = returningLink.href;
  }

  // Carry incoming attribution through to the product without forwarding
  // preview flags or application search parameters.
  for (const link of [returningLink, signInLink, signupLink, guestLink]) {
    const href = new URL(link.href);
    for (const [key, value] of params) {
      if (key.startsWith("utm_")) href.searchParams.set(key, value);
    }
    link.href = href.href;
  }

  const month = document.getElementById("cal-title");
  month.textContent = new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const demo = document.getElementById("demo");
  const demoKey = document.getElementById("demo-key");
  const demoEvent = document.getElementById("demo-event");
  demo.hidden = false;
  function createDemoEvent() {
    if (demoEvent.textContent) return;
    demoEvent.textContent = "New event";
  }
  demoKey.addEventListener("click", createDemoEvent);
  demo.addEventListener("keydown", (event) => {
    if (
      event.key.toLowerCase() === "c" &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      event.preventDefault();
      createDemoEvent();
    }
  });

  const copyButton = document.getElementById("copy-link");
  const desktopUrl = document.getElementById("desktop-url");
  desktopUrl.href = guestLink.href;
  copyButton.hidden = false;
  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(desktopUrl.href);
      document.getElementById("copy-status").textContent =
        "Desktop link copied.";
    } catch {
      desktopUrl.hidden = false;
      desktopUrl.focus();
    }
  });

  const desktopEmail = document.getElementById("desktop-email");
  desktopEmail.hidden = false;
  const emailForm = document.getElementById("email-form");
  const emailStatus = document.getElementById("email-status");
  emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.submitter;
    if (submit) submit.disabled = true;
    emailStatus.textContent = "Sending…";
    const data = new FormData(emailForm);
    try {
      const response = await fetch(
        `${window.COMPASS_API_BASEURL ?? "/api"}/landing/desktop-reminder`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: data.get("email"),
            updates: data.has("updates"),
          }),
        },
      );
      if (!response.ok) throw new Error("Reminder request failed");
      const result = await response.json();
      emailForm.reset();
      emailStatus.textContent =
        data.has("updates") && !result.updatesSubscribed
          ? "The desktop link is on its way. We couldn’t subscribe you to updates."
          : "Check your inbox. Open the link on your computer.";
    } catch {
      emailStatus.textContent =
        "The email didn’t go through. Try again or copy the desktop link.";
    } finally {
      if (submit) submit.disabled = false;
    }
  });

  const platform = navigator.platform?.toLowerCase() ?? "";
  const userAgent = navigator.userAgent?.toLowerCase() ?? "";
  const mod =
    params.get("mod") ??
    (platform.includes("mac") || userAgent.includes("mac") ? "cmd" : "ctrl");
  window.COMPASS = { mod: mod === "cmd" ? "⌘" : "Ctrl" };
})();
