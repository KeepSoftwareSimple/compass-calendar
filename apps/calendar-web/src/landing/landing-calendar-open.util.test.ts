import * as Track from "@web/auth/posthog/track";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import {
  persistentBrowserStore,
  sessionBrowserStore,
} from "@web/common/storage/browser-key-value.store";
import {
  applyLandingCalendarOpenHandoff,
  LANDING_CALENDAR_OPEN_SOURCES,
  readLandingCalendarOpenSource,
} from "@web/landing/landing-calendar-open.util";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

// Uses the real welcome and showcase storage rather than mock.module: a module
// mock leaks into other files in the same bun test process and broke the
// spyOn(Track, "track") assertion in useShiftHoldEventHints.quick-time.test.tsx.
let track: ReturnType<typeof spyOn<typeof Track, "track">>;

const clearOnboardingStorage = () => {
  persistentBrowserStore.remove(STORAGE_KEYS.HAS_SEEN_WELCOME);
  persistentBrowserStore.remove(STORAGE_KEYS.WELCOME_EXIT);
  persistentBrowserStore.remove(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE);
  persistentBrowserStore.remove(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP);
  sessionBrowserStore.remove(STORAGE_KEYS.CALENDAR_ONBOARDING_SOURCE);
};

const stored = (key: string) => persistentBrowserStore.get(key);

describe("readLandingCalendarOpenSource", () => {
  it("returns null off /week", () => {
    expect(
      readLandingCalendarOpenSource("/", new URLSearchParams("from=homepage")),
    ).toBeNull();
  });

  it("allowlists the three owned landing sources", () => {
    expect(
      readLandingCalendarOpenSource(
        "/week",
        new URLSearchParams("from=homepage"),
      ),
    ).toBe("homepage");
    expect(
      readLandingCalendarOpenSource("/week", new URLSearchParams("from=bujo")),
    ).toBe("bujo");
    expect(
      readLandingCalendarOpenSource("/week", new URLSearchParams("from=other")),
    ).toBeNull();
  });
});

describe("applyLandingCalendarOpenHandoff", () => {
  beforeEach(() => {
    clearOnboardingStorage();
    track = spyOn(Track, "track").mockImplementation(() => {});
  });

  afterEach(() => {
    track.mockRestore();
    clearOnboardingStorage();
  });

  it("marks welcome seen, does not queue practice, and tracks homepage for from=homepage", () => {
    applyLandingCalendarOpenHandoff(
      "/week",
      new URLSearchParams("from=homepage"),
    );

    expect(stored(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe("true");
    expect(stored(STORAGE_KEYS.WELCOME_EXIT)).toBe("homepage");
    expect(stored(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP)).toBeNull();
    expect(track).toHaveBeenCalledWith("homepage_calendar_opened");
  });

  it("marks welcome seen, does not queue practice, and tracks bujo for from=bujo", () => {
    applyLandingCalendarOpenHandoff("/week", new URLSearchParams("from=bujo"));

    expect(stored(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe("true");
    expect(stored(STORAGE_KEYS.WELCOME_EXIT)).toBe("bujo");
    expect(stored(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP)).toBeNull();
    expect(track).toHaveBeenCalledWith("bujo_calendar_opened");
  });

  it("tracks Calendar product guest arrivals separately from the homepage", () => {
    applyLandingCalendarOpenHandoff(
      "/week",
      new URLSearchParams("from=calendar_product"),
    );
    expect(stored(STORAGE_KEYS.WELCOME_EXIT)).toBe("calendar_product");
    expect(stored(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP)).toBeNull();
    expect(track).toHaveBeenCalledWith("calendar_product_guest_opened");
  });

  it("does not re-queue practice for a guest who already played it", () => {
    persistentBrowserStore.set(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE, "true");

    applyLandingCalendarOpenHandoff("/week", new URLSearchParams("from=bujo"));

    expect(stored(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe("true");
    expect(stored(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP)).toBeNull();
  });

  it("still tracks when welcome was already dismissed", () => {
    persistentBrowserStore.set(STORAGE_KEYS.HAS_SEEN_WELCOME, "true");
    persistentBrowserStore.set(STORAGE_KEYS.WELCOME_EXIT, "explore");

    applyLandingCalendarOpenHandoff(
      "/week",
      new URLSearchParams("from=homepage"),
    );

    expect(stored(STORAGE_KEYS.WELCOME_EXIT)).toBe("explore");
    expect(stored(STORAGE_KEYS.SHORTCUT_SHOWCASE_STEP)).toBeNull();
    expect(track).toHaveBeenCalledWith("homepage_calendar_opened");
  });

  it("remembers the homepage for the pricing card's signup link", () => {
    applyLandingCalendarOpenHandoff(
      "/",
      new URLSearchParams("auth=signup&from=homepage_plan"),
    );

    expect(
      sessionBrowserStore.get(STORAGE_KEYS.CALENDAR_ONBOARDING_SOURCE),
    ).toBe("homepage");
    expect(track).not.toHaveBeenCalled();
  });

  it("ignores a visitor's own utm_campaign on the signup link", () => {
    applyLandingCalendarOpenHandoff(
      "/",
      new URLSearchParams("auth=signup&utm_campaign=homepage_plan"),
    );

    expect(
      sessionBrowserStore.get(STORAGE_KEYS.CALENDAR_ONBOARDING_SOURCE),
    ).toBeNull();
  });

  it("leaves onboarding storage alone for other sources", () => {
    applyLandingCalendarOpenHandoff("/week", new URLSearchParams("from=other"));
    applyLandingCalendarOpenHandoff("/", new URLSearchParams("from=bujo"));

    expect(stored(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBeNull();
    expect(track).not.toHaveBeenCalled();
  });
});

// The static landing pages hand off by writing `from=` into their /week links,
// which no type can check. Pin every page's value to the owning event map, so a
// new landing page cannot ship a `from` the handoff silently ignores.
describe("landing page /week links", () => {
  const landingDir = `${import.meta.dir}`;
  const knownSources: string[] = LANDING_CALENDAR_OPEN_SOURCES;
  const htmlFiles = readdirSync(landingDir).filter((name) =>
    name.endsWith(".html"),
  );

  const fromValues = (html: string): string[] =>
    Array.from(html.matchAll(/href="\/week\?([^"]*)"/g)).flatMap((match) =>
      Array.from(match[1].matchAll(/(?:^|&amp;|&)from=([^&"]+)/g)).map(
        (from) => from[1],
      ),
    );

  it("finds the landing pages and their calendar links", () => {
    expect(htmlFiles.length).toBeGreaterThan(0);
    const all = htmlFiles.flatMap((name) =>
      fromValues(readFileSync(`${landingDir}/${name}`, "utf8")),
    );
    expect(all.length).toBeGreaterThan(0);
  });

  it.each(htmlFiles)("only uses known handoff sources in %s", (name) => {
    const found = fromValues(readFileSync(`${landingDir}/${name}`, "utf8"));

    for (const from of found) {
      expect(knownSources).toContain(from);
    }
  });
});
