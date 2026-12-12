import { useContext, useMemo } from "react";
import { SessionContext } from "@web/auth/compass/session/session.context";
import {
  selectIsCelebrating,
  useCheckoutCelebrationStore,
} from "@web/billing/checkout-celebration.store";
import { type FeaturePitchChromeInput } from "@web/components/FeaturePitch/feature-pitch-gate.util";
import { type OnboardingSurfaceKind } from "@web/components/RootShell/onboarding-surface";
import { hasShowcaseInProgress } from "@web/components/ShortcutShowcase/showcase.storage";
import {
  selectShowcaseActive,
  useShortcutShowcaseStore,
} from "@web/components/ShortcutShowcase/showcase.store";
import {
  selectWelcomeFirstVisitOpen,
  selectWelcomeGuideOpen,
  useWelcomeGuideStore,
} from "@web/components/WelcomeModal/welcome.guide.store";
import {
  selectClosedForGuestAuthHandoff,
  selectGuestMeetingSetupActive,
  selectIsAboutOpen,
  selectIsSettingsOpen,
  useSettingsStore,
} from "@web/settings/settings.store";

export function useFeaturePitchChrome(input: {
  isAuthModalOpen: boolean;
  checkoutRequested: boolean;
  gateStatus: string | null;
  showCalendarOnboarding: boolean;
  activeOnboardingSurface: OnboardingSurfaceKind | null;
  welcomeModalEligible: boolean;
}): FeaturePitchChromeInput {
  const { authenticated } = useContext(SessionContext);
  const isSettingsOpen = useSettingsStore(selectIsSettingsOpen);
  const isAboutOpen = useSettingsStore(selectIsAboutOpen);
  const guestMeetingSetupActive = useSettingsStore(
    selectGuestMeetingSetupActive,
  );
  const closedForGuestAuthHandoff = useSettingsStore(
    selectClosedForGuestAuthHandoff,
  );
  const isWelcomeGuideOpen = useWelcomeGuideStore(selectWelcomeGuideOpen);
  const isWelcomeFirstVisitOpen = useWelcomeGuideStore(
    selectWelcomeFirstVisitOpen,
  );
  const isShortcutShowcaseActive =
    useShortcutShowcaseStore(selectShowcaseActive);
  const isCheckoutCelebration =
    useCheckoutCelebrationStore(selectIsCelebrating);

  return useMemo(
    (): FeaturePitchChromeInput => ({
      isAuthModalOpen: input.isAuthModalOpen,
      isSettingsOpen,
      isAboutOpen,
      guestMeetingSetupActive,
      closedForGuestAuthHandoff,
      activeOnboardingSurface: input.activeOnboardingSurface,
      isWelcomeGuideOpen,
      welcomeModalEligible: input.welcomeModalEligible,
      isWelcomeFirstVisitOpen,
      isShortcutShowcaseActive,
      showcaseInProgress: hasShowcaseInProgress(),
      checkoutRequested: input.checkoutRequested,
      isCheckoutCelebration,
      billingGateOpen: input.gateStatus !== null,
      showCalendarOnboarding: input.showCalendarOnboarding,
      authenticated,
    }),
    [
      input.isAuthModalOpen,
      input.checkoutRequested,
      input.gateStatus,
      input.showCalendarOnboarding,
      input.activeOnboardingSurface,
      input.welcomeModalEligible,
      isSettingsOpen,
      isAboutOpen,
      guestMeetingSetupActive,
      closedForGuestAuthHandoff,
      isWelcomeGuideOpen,
      isWelcomeFirstVisitOpen,
      isShortcutShowcaseActive,
      isCheckoutCelebration,
      authenticated,
    ],
  );
}
