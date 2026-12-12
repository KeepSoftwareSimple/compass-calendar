import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { afterEach, describe, expect, it, mock } from "bun:test";

const track = mock();
mock.module("@web/auth/posthog/track", () => ({ track }));

const markWelcomeSeen = mock();
const hasSeenWelcome = mock(() => false);
mock.module("@web/components/WelcomeModal/welcome.modal.util", () => ({
  hasSeenWelcome,
  markWelcomeSeen,
}));

const markShowcaseInProgress = mock();
const hasSeenShortcutShowcase = mock(() => false);
mock.module("@web/components/ShortcutShowcase/showcase.storage", () => ({
  hasSeenShortcutShowcase,
  markShowcaseInProgress,
}));

const { applyLandingCalendarOpenHandoff, readLandingCalendarOpenSource } =
  require("@web/landing/landing-calendar-open.util") as typeof import("@web/landing/landing-calendar-open.util");

describe("readLandingCalendarOpenSource", () => {
  it("returns null off /week", () => {
    expect(
      readLandingCalendarOpenSource("/", new URLSearchParams("from=homepage")),
    ).toBeNull();
  });

  it("allowlists homepage and bujo only", () => {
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
  afterEach(() => {
    track.mockClear();
    markWelcomeSeen.mockClear();
    markShowcaseInProgress.mockClear();
    hasSeenWelcome.mockReset();
    hasSeenWelcome.mockReturnValue(false);
    hasSeenShortcutShowcase.mockReset();
    hasSeenShortcutShowcase.mockReturnValue(false);
    persistentBrowserStore.remove(STORAGE_KEYS.HAS_SEEN_WELCOME);
  });

  it("marks welcome seen and tracks homepage for from=homepage", () => {
    applyLandingCalendarOpenHandoff(
      "/week",
      new URLSearchParams("from=homepage&utm_source=landing"),
    );

    expect(markShowcaseInProgress).toHaveBeenCalledTimes(1);
    expect(markWelcomeSeen).toHaveBeenCalledWith("homepage");
    expect(track).toHaveBeenCalledWith("homepage_calendar_opened");
  });

  it("marks welcome seen and tracks bujo for from=bujo", () => {
    applyLandingCalendarOpenHandoff(
      "/week",
      new URLSearchParams("from=bujo&utm_source=landing"),
    );

    expect(markShowcaseInProgress).toHaveBeenCalledTimes(1);
    expect(markWelcomeSeen).toHaveBeenCalledWith("bujo");
    expect(track).toHaveBeenCalledWith("bujo_calendar_opened");
  });

  it("still tracks when welcome was already dismissed", () => {
    hasSeenWelcome.mockReturnValue(true);

    applyLandingCalendarOpenHandoff(
      "/week",
      new URLSearchParams("from=homepage"),
    );

    expect(markWelcomeSeen).not.toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith("homepage_calendar_opened");
  });
});
