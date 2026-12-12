import {
  accountAgeMsFromTrialEnd,
  type FeaturePitchChromeInput,
  isFeaturePitchChromeBlocked,
  mayShowFeaturePitch,
  reflectionInviteEstablishedUserEligible,
  selectActiveFeaturePitch,
} from "@web/components/FeaturePitch/feature-pitch-gate.util";
import { describe, expect, it } from "bun:test";

const clearChrome = (): FeaturePitchChromeInput => ({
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
});

describe("isFeaturePitchChromeBlocked", () => {
  it("blocks during guest meeting setup with settings open", () => {
    expect(
      isFeaturePitchChromeBlocked({
        ...clearChrome(),
        isSettingsOpen: true,
        guestMeetingSetupActive: true,
      }),
    ).toBe(true);
  });

  it("blocks while an onboarding surface is active", () => {
    expect(
      isFeaturePitchChromeBlocked({
        ...clearChrome(),
        activeOnboardingSurface: "welcomeModal",
      }),
    ).toBe(true);
  });

  it("allows a signed-in user on an open calendar", () => {
    expect(isFeaturePitchChromeBlocked(clearChrome())).toBe(false);
  });
});

describe("reflectionInviteEstablishedUserEligible", () => {
  const nowMs = Date.parse("2026-02-01T12:00:00.000Z");
  const trialEndsAt = "2026-02-08T12:00:00.000Z";

  it("requires showcase, first event, week navigation, and seven days on trial", () => {
    expect(
      reflectionInviteEstablishedUserEligible({
        nowMs,
        hasSeenShortcutShowcase: true,
        firstEventDone: true,
        hasWeekCalendarEngagement: true,
        trialEndsAt,
        trialLengthDays: 7,
      }),
    ).toBe(false);

    const agedMs = Date.parse("2026-02-09T12:00:00.000Z");
    expect(
      reflectionInviteEstablishedUserEligible({
        nowMs: agedMs,
        hasSeenShortcutShowcase: true,
        firstEventDone: true,
        hasWeekCalendarEngagement: true,
        trialEndsAt,
        trialLengthDays: 7,
      }),
    ).toBe(true);
  });

  it("stays false for a brand-new account with no week use", () => {
    expect(
      reflectionInviteEstablishedUserEligible({
        nowMs,
        hasSeenShortcutShowcase: false,
        firstEventDone: false,
        hasWeekCalendarEngagement: false,
        trialEndsAt,
        trialLengthDays: 7,
      }),
    ).toBe(false);
  });
});

describe("accountAgeMsFromTrialEnd", () => {
  it("derives signup age from trial end and trial length", () => {
    const nowMs = Date.parse("2026-01-15T00:00:00.000Z");
    expect(accountAgeMsFromTrialEnd("2026-01-20T00:00:00.000Z", 7, nowMs)).toBe(
      2 * 86_400_000,
    );
  });
});

describe("selectActiveFeaturePitch", () => {
  it("shows at most one pitch by priority", () => {
    expect(
      selectActiveFeaturePitch({
        reflectionInvite: true,
        localModeConnect: true,
        firstEventPrompt: true,
      }),
    ).toBe("firstEventPrompt");
  });

  it("respects chrome blocking via mayShowFeaturePitch", () => {
    const chrome = {
      ...clearChrome(),
      isSettingsOpen: true,
    };
    expect(
      mayShowFeaturePitch("reflectionInvite", chrome, {
        reflectionInvite: true,
      }),
    ).toBe(false);
  });
});
