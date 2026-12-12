import { isBottomNoticeStackSuppressed } from "@web/components/BottomNoticeStack/bottom-notice-stack-suppressed";
import { type FeaturePitchChromeInput } from "@web/components/FeaturePitch/feature-pitch-gate.util";
import { describe, expect, it } from "bun:test";

const clear: FeaturePitchChromeInput = {
  isAuthModalOpen: false,
  isSettingsOpen: false,
  isAboutOpen: false,
  guestMeetingSetupActive: false,
  closedForGuestAuthHandoff: false,
  activeOnboardingSurface: null,
  isWelcomeGuideOpen: false,
  welcomeModalEligible: false,
  isWelcomeFirstVisitOpen: false,
  isShortcutShowcaseActive: false,
  showcaseInProgress: false,
  checkoutRequested: false,
  isCheckoutCelebration: false,
  billingGateOpen: false,
  showCalendarOnboarding: true,
  authenticated: true,
};

describe("isBottomNoticeStackSuppressed", () => {
  it("is false when auth and blocking modals are clear", () => {
    expect(isBottomNoticeStackSuppressed(clear)).toBe(false);
  });

  it("is true while the auth modal is open", () => {
    expect(
      isBottomNoticeStackSuppressed({ ...clear, isAuthModalOpen: true }),
    ).toBe(true);
  });

  it("is true while guest meeting setup is active", () => {
    expect(
      isBottomNoticeStackSuppressed({
        ...clear,
        guestMeetingSetupActive: true,
        isSettingsOpen: true,
      }),
    ).toBe(true);
  });

  it("is true while the shortcut showcase is open", () => {
    expect(
      isBottomNoticeStackSuppressed({
        ...clear,
        isShortcutShowcaseActive: true,
      }),
    ).toBe(true);
  });
});
