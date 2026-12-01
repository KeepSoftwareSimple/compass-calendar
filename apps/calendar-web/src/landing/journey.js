// Compass copy, links and visitor detection for the landing game at /start.
// Edit the pitch and the links here.
// No em-dashes in this file: it is user-facing copy.
(() => {
  const params = new URLSearchParams(window.location.search);

  // The app records a completed sign-in in localStorage (see
  // auth/compass/state/auth.state.util.ts). On the real origin this tells us
  // the visitor has an account on this browser. Preview override:
  // add ?returning=1 to the URL.
  function hasSignedInBefore() {
    if (params.has("returning")) return true;
    try {
      const stored = JSON.parse(localStorage.getItem("compass.auth"));
      return stored?.hasAuthenticated === true;
    } catch {
      return false;
    }
  }

  // The app itself is desktop-only for now. Preview override: ?mobile=1.
  const isMobile =
    params.has("mobile") ||
    (window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 768);

  // "Mod" is Cmd on a Mac and Ctrl everywhere else. The app resolves this with
  // detectPlatform() from @tanstack/hotkeys, which reads navigator.platform and
  // the user agent (see components/Shortcuts/ShortcutLabel.tsx). This page is
  // static and cannot import it, so the rule is mirrored here and must stay in
  // step with it: a visitor told "Ctrl+K" in the tour must not meet a Cmd
  // keycap in the app. navigator.platform alone is not enough, since browsers
  // have begun to freeze or blank it. Preview override: ?mod=cmd or ?mod=ctrl.
  const CMD_SYMBOL = "\u2318";
  function modifierKeyLabel() {
    const override = params.get("mod");
    if (override === "cmd") return CMD_SYMBOL;
    if (override === "ctrl") return "Ctrl";
    const platform = navigator.platform?.toLowerCase() ?? "";
    const userAgent = navigator.userAgent?.toLowerCase() ?? "";
    const isMac = platform.includes("mac") || userAgent.includes("mac");
    return isMac ? CMD_SYMBOL : "Ctrl";
  }

  function calendarUrl(search) {
    const url = new URL("/week", window.location.origin);
    url.search = new URLSearchParams({
      utm_source: "landing",
      utm_campaign: "homepage",
      ...search,
    });
    for (const [key, value] of params) {
      if (key.startsWith("utm_")) url.searchParams.set(key, value);
    }
    return url.href;
  }

  const returning = hasSignedInBefore();
  window.COMPASS = {
    visitor: { returning, mobile: isMobile, mod: modifierKeyLabel() },
    appUrl: calendarUrl(returning ? {} : { from: "homepage" }),
    signInUrl: calendarUrl({ auth: "login" }),
    signupUrl: calendarUrl({ auth: "signup" }),
    links: {
      docs: "https://docs.compasscalendar.com/docs",
      github: document.getElementById("source-link").href,
      changelog: "https://changelog.compasscalendar.com",
      blog: "https://www.compasscalendar.com/blog",
    },
    reminderUrl: `${window.COMPASS_API_BASEURL ?? "/api"}/landing/desktop-reminder`,
    // A new tab, so the visitor still has Compass open when they come back.
    open(name) {
      const url = this.links[name];
      // "noopener" as a feature makes window.open return null, so cut the
      // opener by hand and keep the return value to detect a popup blocker.
      const tab = window.open(url, "_blank");
      if (tab) tab.opener = null;
      else window.location.assign(url);
    },
    async emailMeTheLink(email, updates) {
      try {
        const response = await fetch(this.reminderUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, updates }),
        });
        return response.ok ? await response.json() : null;
      } catch {
        return null;
      }
    },
    // Mobile handoff: copy the app link so it can be opened on a computer.
    async copyAppLink() {
      const link = new URL(this.appUrl, window.location.origin).href;
      try {
        await navigator.clipboard.writeText(link);
        return true;
      } catch {
        window.prompt("Copy this link and open it on a computer:", link);
        return false;
      }
    },
  };

  // Header links work without the game, so nobody is ever trapped in it.
  const { visitor, appUrl, signInUrl, signupUrl } = window.COMPASS;
  for (const link of document.querySelectorAll("[data-app]")) {
    link.href = appUrl;
    if (visitor.returning) link.textContent = "My calendar";
  }
  const signup = document.querySelector("[data-signup]");
  signup.href = signupUrl;
  signup.hidden = visitor.returning;
  document.getElementById("cal-title").textContent =
    new Date().toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  for (const link of document.querySelectorAll("[data-signin]")) {
    link.href = signInUrl;
    link.hidden = visitor.returning;
  }
})();
