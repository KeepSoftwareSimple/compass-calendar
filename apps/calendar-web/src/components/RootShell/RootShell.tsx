import { Outlet, useLocation, useSearch } from "@tanstack/react-router";
import {
  lazy,
  Suspense,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  readSessionResolved,
  subscribeSessionResolved,
} from "@web/auth/compass/session/auth-session.store";
import { SessionContext } from "@web/auth/compass/session/session.context";
import { ConnectAppleForm } from "@web/auth/providers/ConnectAppleForm";
import { GoogleOAuthSignupScopesRecovery } from "@web/auth/providers/GoogleOAuthSignupScopesRecovery";
import { MissingPermissionsModal } from "@web/auth/providers/MissingPermissionsModal";
import { BillingAwaitingCheckoutBanner } from "@web/billing/BillingAwaitingCheckoutBanner";
import { BillingGateModal } from "@web/billing/BillingGateModal";
import { BillingPastDueBanner } from "@web/billing/BillingPastDueBanner";
import { useAppConfigQuery } from "@web/billing/billing.query";
import { CheckoutCelebrationModal } from "@web/billing/CheckoutCelebrationModal";
import { CheckoutOverlay } from "@web/billing/CheckoutOverlay";
import {
  selectIsCelebrating,
  useCheckoutCelebrationStore,
} from "@web/billing/checkout-celebration.store";
import { useAppAccess } from "@web/billing/useAppAccess";
import { useSyncBillingWriteLock } from "@web/billing/useBillingWriteLock";
import { usePlanChangeToasts } from "@web/billing/usePlanChangeToasts";
import { useGuestMeetingSetupEntry } from "@web/booking/useGuestMeetingSetupEntry";
import { useGuestMeetingSetupResume } from "@web/booking/useGuestMeetingSetupResume";
import { useGuestRsvpNotice } from "@web/booking/useGuestRsvpNotice";
import { useNewMeetingsNotice } from "@web/booking/useNewMeetingsNotice";
import { isMobileOS } from "@web/common/utils/device/device.util";
import { isSearchFlagOn } from "@web/common/utils/parse/search-flag.util";
import { AuthModal } from "@web/components/AuthModal/AuthModal";
import { AuthModalProvider } from "@web/components/AuthModal/AuthModalProvider";
import {
  useAuthModalState,
  VIEW_TO_PARAM,
} from "@web/components/AuthModal/hooks/useAuthModal";
import { BottomNoticeStack } from "@web/components/BottomNoticeStack/BottomNoticeStack";
import { isBottomNoticeStackSuppressed } from "@web/components/BottomNoticeStack/bottom-notice-stack-suppressed";
import { ConnectCalendarPromptGate } from "@web/components/ConnectCalendarPrompt/ConnectCalendarPromptGate";
import { useConnectCalendarPromptSurfaceEligible } from "@web/components/ConnectCalendarPrompt/useConnectCalendarPromptSurfaceEligible";
import { FeaturePitchGateProvider } from "@web/components/FeaturePitch/FeaturePitchChromeContext";
import { DEFAULT_TRIAL_LENGTH_DAYS } from "@web/components/FeaturePitch/feature-pitch-gate.util";
import { useFeaturePitchChrome } from "@web/components/FeaturePitch/useFeaturePitchChrome";
import { FirstEventPrompt } from "@web/components/FirstEventPrompt/FirstEventPrompt";
import { useFirstEventPromptSurfaceEligible } from "@web/components/FirstEventPrompt/useFirstEventPromptSurfaceEligible";
import { LocalModeConnectPrompt } from "@web/components/LocalModeConnectPrompt/LocalModeConnectPrompt";
import { useLocalModeConnectPromptEligible } from "@web/components/LocalModeConnectPrompt/useLocalModeConnectPromptEligible";
import { PointerHint } from "@web/components/PointerHint/PointerHint";
import { ReflectionInvite } from "@web/components/ReflectionInvite/ReflectionInvite";
import {
  type OnboardingSurfaceFlags,
  selectActiveSurface,
} from "@web/components/RootShell/onboarding-surface";
import {
  hasPlayDeepLink,
  ShowcasePlayLink,
} from "@web/components/ShortcutShowcase/play-link";
import { ShortcutShowcase } from "@web/components/ShortcutShowcase/ShortcutShowcase";
import {
  selectShortcutShowcaseSurfaceEligible,
  selectShowcaseActive,
  shortcutShowcaseActions,
  useShortcutShowcaseStore,
} from "@web/components/ShortcutShowcase/showcase.store";
import { UpNextBanner } from "@web/components/Sidebar/UpNextCard/UpNextBanner";
import { WelcomeGuideModal } from "@web/components/WelcomeModal/WelcomeGuideModal";
import { WelcomeModal } from "@web/components/WelcomeModal/WelcomeModal";
import {
  selectWelcomeFirstVisitOpen,
  selectWelcomeGuideOpen,
  selectWelcomeGuideSurfaceEligible,
  useWelcomeGuideStore,
} from "@web/components/WelcomeModal/welcome.guide.store";
import {
  hasSeenWelcome,
  isWelcomeOnboardingPathBlocked,
  selectWelcomeModalSurfaceEligible,
} from "@web/components/WelcomeModal/welcome.modal.util";
import { useUpcomingEventNotifier } from "@web/notifications/useUpcomingEventNotifier";
import {
  selectGuestMeetingSetupActive,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useSettingsSearchEntry } from "@web/settings/useSettingsSearchEntry";
import { useEventContextMenuShortcut } from "@web/shortcuts/context-menu/useEventContextMenuShortcut";
import { useGoToDateShortcut } from "@web/shortcuts/go-to-date/useGoToDateShortcut";
import { useHideEventShortcut } from "@web/shortcuts/hide-event/useHideEventShortcut";
import {
  selectPointerHintSurfaceEligible,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import { useFocusNoticeShortcut } from "@web/shortcuts/notice-focus/useFocusNoticeShortcut";
import { useOpenLocationShortcut } from "@web/shortcuts/open-location/useOpenLocationShortcut";
import {
  useCalendarShellShortcuts,
  useNavigationShortcuts,
} from "@web/shortcuts/useGlobalShortcuts";
import { isLifePathname } from "./isLifePathname";
import { useSuspendCalendarGridOnLifeView } from "./useSuspendCalendarGridOnLifeView";

const OfferCheckoutOverlay = lazy(
  () => import("@web/billing/OfferCheckoutOverlay"),
);

/**
 * The auth modal is driven by the router's `?auth=` search param, so its
 * provider must live inside the router (a sibling to `RouterProvider` can't
 * call router hooks). Mounting it at the root route also keeps the modal
 * available on every matched route, including 404s.
 */
export function RootShell() {
  const { pathname } = useLocation();
  const isLifeView = isLifePathname(pathname);
  useSuspendCalendarGridOnLifeView();
  const deferCalendarOnboarding = isLifeView;
  const { authenticated } = useContext(SessionContext);
  const guestMeetingSetupActive = useSettingsStore(
    selectGuestMeetingSetupActive,
  );
  const rootSearch = useSearch({ from: "__root__" });
  const { auth: authParam } = rootSearch;
  const checkoutRequested = isSearchFlagOn(rootSearch.checkout);
  const sessionResolved = useSyncExternalStore(
    subscribeSessionResolved,
    readSessionResolved,
  );
  const welcomeOnboardingPathBlocked = isWelcomeOnboardingPathBlocked(
    pathname,
    rootSearch,
  );
  const { isOpen: isAuthModalOpen } = useAuthModalState();
  const signupTrialStepActive =
    authenticated && authParam?.toLowerCase() === VIEW_TO_PARAM.startTrial;
  // The keyboard onboarding overlays paint over MobileGate (they're fixed
  // full-screen), so a phone user would finish the whole walkthrough only to
  // land on "open this on a computer". Gate them up front instead.
  const isMobile = useMemo(() => isMobileOS(), []);
  const isWelcomeGuideOpen = useWelcomeGuideStore(selectWelcomeGuideOpen);
  const isWelcomeFirstVisitOpen = useWelcomeGuideStore(
    selectWelcomeFirstVisitOpen,
  );
  const access = useAppAccess();
  const reflectionTrialEndsAt =
    access.kind === "server" ? access.trialEndsAt : null;
  const reflectionTrialLengthDays =
    useAppConfigQuery().data?.billing.trialLengthDays ??
    DEFAULT_TRIAL_LENGTH_DAYS;
  const isCelebrating = useCheckoutCelebrationStore(selectIsCelebrating);
  const isShowcaseActive = useShortcutShowcaseStore(selectShowcaseActive);
  const pointerHintEligible = usePointerHintStore(
    selectPointerHintSurfaceEligible,
  );
  const connectCalendarPromptEligible = useConnectCalendarPromptSurfaceEligible(
    isAuthModalOpen || checkoutRequested,
  );
  const firstEventPromptEligible = useFirstEventPromptSurfaceEligible(
    isAuthModalOpen || checkoutRequested,
  );
  useSyncBillingWriteLock();
  usePlanChangeToasts();
  useNavigationShortcuts();
  useCalendarShellShortcuts();
  useFocusNoticeShortcut();
  useEventContextMenuShortcut();
  useHideEventShortcut();
  useOpenLocationShortcut();
  useGoToDateShortcut();
  // Must stay mounted on every route, including Life, so the 5-minute
  // heads-up still fires while the calendar grid is not on screen.
  useUpcomingEventNotifier();
  // Claims new guest bookings once per load (and on return to the tab
  // after five minutes). No-ops when booking is off or the session is
  // anonymous.
  useNewMeetingsNotice();
  useGuestRsvpNotice();
  useGuestMeetingSetupEntry();
  useGuestMeetingSetupResume();
  useSettingsSearchEntry();

  const readOnlyStatus =
    access.kind === "server" && access.isReadOnly ? access.status : null;
  const isAwaitingCheckoutExplore =
    readOnlyStatus === "awaiting_checkout" && !signupTrialStepActive;
  // Full-screen gate for post-trial read-only states only. New accounts in
  // `awaiting_checkout` browse the calendar until they write or opt in.
  const gateStatus =
    isCelebrating ||
    checkoutRequested ||
    signupTrialStepActive ||
    isAwaitingCheckoutExplore
      ? null
      : readOnlyStatus;
  const showAwaitingCheckoutBanner =
    isAwaitingCheckoutExplore && !isCelebrating && !checkoutRequested;
  const showCalendarOnboarding =
    gateStatus === null &&
    !isCelebrating &&
    !checkoutRequested &&
    !deferCalendarOnboarding &&
    !isMobile;
  const showPastDue = access.kind === "server" && access.status === "past_due";

  // Also picks up the Block Party run a welcome sign-up queued, once the
  // sign-up and trial steps in the auth modal are out of the way.
  useEffect(() => {
    if (!showCalendarOnboarding || isAuthModalOpen || hasPlayDeepLink()) return;
    if (!hasSeenWelcome()) return;
    shortcutShowcaseActions.resumeIfInProgress();
  }, [showCalendarOnboarding, isAuthModalOpen]);

  const onboardingFlags = useMemo((): OnboardingSurfaceFlags => {
    const billingGateClear = gateStatus === null;
    return {
      billingGate: gateStatus !== null,
      checkoutCelebration: isCelebrating,
      welcomeModal: selectWelcomeModalSurfaceEligible(
        showCalendarOnboarding,
        authenticated,
        isWelcomeFirstVisitOpen,
        guestMeetingSetupActive,
        welcomeOnboardingPathBlocked,
      ),
      shortcutShowcase: selectShortcutShowcaseSurfaceEligible(
        showCalendarOnboarding,
        isShowcaseActive,
      ),
      welcomeGuide: selectWelcomeGuideSurfaceEligible(
        billingGateClear && !checkoutRequested,
        isWelcomeGuideOpen,
      ),
      // On a phone the Meeting page asks for a calendar itself.
      connectCalendarPrompt:
        billingGateClear && connectCalendarPromptEligible && !isMobile,
      firstEventPrompt: showCalendarOnboarding && firstEventPromptEligible,
      pointerHint: !isLifeView && !checkoutRequested && pointerHintEligible,
    };
  }, [
    gateStatus,
    checkoutRequested,
    isCelebrating,
    showCalendarOnboarding,
    authenticated,
    isShowcaseActive,
    isWelcomeGuideOpen,
    isWelcomeFirstVisitOpen,
    guestMeetingSetupActive,
    welcomeOnboardingPathBlocked,
    connectCalendarPromptEligible,
    firstEventPromptEligible,
    isLifeView,
    isMobile,
    pointerHintEligible,
  ]);

  const activeOnboardingSurface = selectActiveSurface(onboardingFlags);
  const featurePitchChrome = useFeaturePitchChrome({
    isAuthModalOpen,
    checkoutRequested,
    gateStatus,
    showCalendarOnboarding,
    activeOnboardingSurface,
    welcomeModalEligible: onboardingFlags.welcomeModal,
  });
  const suppressBottomNoticeStack =
    isBottomNoticeStackSuppressed(featurePitchChrome);
  const localModeConnect = useLocalModeConnectPromptEligible(isAuthModalOpen);
  const firstEventPitchLive = activeOnboardingSurface === "firstEventPrompt";
  const localModePitchLive =
    localModeConnect.isLive &&
    !suppressBottomNoticeStack &&
    !firstEventPitchLive;
  const reflectionPitchSlotAllowed =
    !suppressBottomNoticeStack &&
    !firstEventPitchLive &&
    !localModePitchLive &&
    activeOnboardingSurface === null;
  const featurePitchLive = {
    firstEventPrompt: firstEventPitchLive,
    connectCalendarPrompt: activeOnboardingSurface === "connectCalendarPrompt",
    pointerHint: activeOnboardingSurface === "pointerHint",
    shortcutShowcase: activeOnboardingSurface === "shortcutShowcase",
    welcomeModal: activeOnboardingSurface === "welcomeModal",
    welcomeGuide: activeOnboardingSurface === "welcomeGuide",
    localModeConnect: localModePitchLive,
    reflectionInvite: reflectionPitchSlotAllowed,
    meetingPageNudge: false,
  };

  // The gate and the celebration own the screen: the onboarding cards sit at
  // Z_INDEX_TOOLTIP (above Z_INDEX_MODAL), so leaving them mounted would let
  // a gated or celebrating user click straight through and keep touring. They
  // are suppressed rather than living in a second copy of this tree, which
  // keeps Outlet's slot stable — swapping tree shapes remounts the whole
  // calendar.
  return (
    <FeaturePitchGateProvider
      chrome={featurePitchChrome}
      livePitches={featurePitchLive}
    >
      <AuthModalProvider>
        {showPastDue && <BillingPastDueBanner />}
        {showAwaitingCheckoutBanner && <BillingAwaitingCheckoutBanner />}
        <Outlet />
        {(!checkoutRequested || sessionResolved) && <AuthModal />}
        {checkoutRequested &&
          sessionResolved &&
          !isAuthModalOpen &&
          !isCelebrating && (
            <Suspense fallback={null}>
              <OfferCheckoutOverlay />
            </Suspense>
          )}
        <ConnectAppleForm />
        <GoogleOAuthSignupScopesRecovery />
        <MissingPermissionsModal />
        {gateStatus === null && !checkoutRequested && <CheckoutOverlay />}
        {showCalendarOnboarding && <ShowcasePlayLink />}
        {activeOnboardingSurface === "billingGate" && gateStatus !== null && (
          <BillingGateModal status={gateStatus} />
        )}
        {activeOnboardingSurface === "checkoutCelebration" && (
          <CheckoutCelebrationModal />
        )}
        {activeOnboardingSurface === "welcomeModal" && <WelcomeModal />}
        {activeOnboardingSurface === "shortcutShowcase" && <ShortcutShowcase />}
        {activeOnboardingSurface === "welcomeGuide" && <WelcomeGuideModal />}
        {activeOnboardingSurface === "connectCalendarPrompt" && (
          <ConnectCalendarPromptGate />
        )}
        {activeOnboardingSurface === "pointerHint" && <PointerHint />}
        {!isMobile && !checkoutRequested && !suppressBottomNoticeStack && (
          <UpNextBanner />
        )}
        <BottomNoticeStack suppressed={suppressBottomNoticeStack}>
          {/* Phone visitors only see MobileGate; a bottom notice card steals
            tray touches and breaks Time Block Party drag/tap. */}
          {activeOnboardingSurface === "firstEventPrompt" && (
            <FirstEventPrompt />
          )}
          {/* One ask at a time: the meeting setup flow ends in its own sign-up,
            and the Life view shows its own intro to visitors who may not yet
            know what this app is. */}
          {!isMobile && !isLifeView && !checkoutRequested && (
            <LocalModeConnectPrompt slotAllowed={localModePitchLive} />
          )}
          {/* Weekly reflections are asked about last, once onboarding is done. */}
          {!isMobile && !checkoutRequested && (
            <ReflectionInvite
              slotAllowed={reflectionPitchSlotAllowed}
              trialEndsAt={reflectionTrialEndsAt}
              trialLengthDays={reflectionTrialLengthDays}
            />
          )}
        </BottomNoticeStack>
      </AuthModalProvider>
    </FeaturePitchGateProvider>
  );
}
