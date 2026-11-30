import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import {
  COMMAND_PALETTE_PLACEHOLDER,
  getMoreCommandPaletteSections,
  getSettingsCommandItem,
  PERSONAL_ONBOARDING_URL,
} from "@web/components/CommandPalette/more.cmd.constants";
import { DEMO_VIDEO_URL } from "@web/components/DemoVideo/demo-video.constants";
import {
  feedbackActions,
  selectFeedbackRequest,
  useFeedbackStore,
} from "@web/components/Feedback/feedback.store";
import {
  selectIsAboutOpen,
  selectIsSettingsOpen,
  selectOverlayOpenedFromPalette,
  selectSettingsPage,
  useSettingsStore,
} from "@web/settings/settings.store";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

describe("getMoreCommandPaletteSections", () => {
  const originalWindowOpen = window.open;
  const mockWindowOpen = mock();

  beforeEach(() => {
    feedbackActions.close();
    useSettingsStore.setState({
      isAboutOpen: false,
      isSettingsOpen: false,
      settingsPage: "accounts",
      overlayOpenedFromPalette: false,
    });
    mockWindowOpen.mockClear();
    window.open = mockWindowOpen;
  });

  afterEach(() => {
    window.open = originalWindowOpen;
  });

  it("omits feedback commands when PostHog is not enabled", () => {
    const [section] = getMoreCommandPaletteSections("week", false);

    expect(section.items.map((item) => item.label)).toEqual([
      "Settings",
      "Watch demo video",
      "Book personal onboarding",
      "About Compass",
    ]);
    expect(COMMAND_PALETTE_PLACEHOLDER).toBe(
      "Search commands, events, or type a date",
    );
  });

  it("opens the feedback request from the cloud command", () => {
    const [section] = getMoreCommandPaletteSections("day", true);
    expect(section.items).toHaveLength(5);
    expect(
      section.items.find((item) => item.id === "report-bug"),
    ).toBeUndefined();
    const shareFeedback = section.items.find(
      (item) => item.id === "share-feedback",
    );

    shareFeedback?.onClick?.();
    expect(selectFeedbackRequest(useFeedbackStore.getState())).toEqual({
      view: "day",
    });
    expect(selectOverlayOpenedFromPalette(useSettingsStore.getState())).toBe(
      true,
    );
  });

  it("offers feedback from Life", () => {
    const [section] = getMoreCommandPaletteSections("life", true);
    section.items.find((item) => item.id === "share-feedback")?.onClick?.();

    expect(selectFeedbackRequest(useFeedbackStore.getState())).toEqual({
      view: "life",
    });
  });

  it("opens the About modal from the about command", () => {
    const [section] = getMoreCommandPaletteSections("week", false);
    const about = section.items.find((item) => item.id === "about");

    about?.onClick?.();

    expect(selectIsAboutOpen(useSettingsStore.getState())).toBe(true);
    expect(selectOverlayOpenedFromPalette(useSettingsStore.getState())).toBe(
      true,
    );
  });

  it("opens the personal onboarding meeting link in a new tab", () => {
    const [section] = getMoreCommandPaletteSections("week", false);
    const bookOnboarding = section.items.find(
      (item) => item.id === "book-personal-onboarding",
    );

    bookOnboarding?.onClick?.();

    expect(mockWindowOpen).toHaveBeenCalledTimes(1);
    expect(mockWindowOpen).toHaveBeenCalledWith(
      PERSONAL_ONBOARDING_URL,
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("opens the demo video in a new tab", () => {
    const [section] = getMoreCommandPaletteSections("week", false);
    section.items.find((item) => item.id === "watch-demo-video")?.onClick?.();

    expect(mockWindowOpen).toHaveBeenCalledWith(
      DEMO_VIDEO_URL,
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("opens Settings from the settings command", () => {
    const item = getSettingsCommandItem();

    expect(item.shortcut).toEqual([
      ...APP_SHORTCUT_BINDINGS.otherSettings.keycaps,
    ]);
    item.onClick?.();

    expect(selectIsSettingsOpen(useSettingsStore.getState())).toBe(true);
    expect(selectSettingsPage(useSettingsStore.getState())).toBe("accounts");
    expect(selectOverlayOpenedFromPalette(useSettingsStore.getState())).toBe(
      true,
    );
  });
});
