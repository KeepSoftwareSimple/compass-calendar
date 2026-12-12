import { type FeaturePitchChromeInput } from "@web/components/FeaturePitch/feature-pitch-gate.util";
import { hasSeenWelcome } from "@web/components/WelcomeModal/welcome.modal.util";

/** True while auth or a blocking onboarding modal owns the screen. */
export function isBottomNoticeStackSuppressed(
  input: FeaturePitchChromeInput,
): boolean {
  if (input.isAuthModalOpen) return true;
  // Settings/about still deliver transactional toasts; feature pitches use
  // isFeaturePitchChromeBlocked instead.
  if (input.guestMeetingSetupActive || input.closedForGuestAuthHandoff) {
    return true;
  }
  if (
    input.checkoutRequested ||
    input.isCheckoutCelebration ||
    input.billingGateOpen
  ) {
    return true;
  }
  if (input.isWelcomeGuideOpen || input.welcomeModalEligible) return true;
  if (input.isShortcutShowcaseActive || input.showcaseInProgress) return true;
  if (
    input.showCalendarOnboarding &&
    !input.authenticated &&
    !hasSeenWelcome()
  ) {
    return true;
  }
  if (input.isWelcomeFirstVisitOpen) return true;
  // The first-event prompt renders inside this stack; do not suppress for it.
  return false;
}
