import { DotIcon } from "@phosphor-icons/react/dist/csr/Dot";
import { useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import classNames from "classnames";
import {
  type FC,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { BILLING_PLAN } from "@core/constants/billing.constants";
import { trackSignupStep } from "@web/auth/posthog/signup-funnel";
import { consumeGoogleAuthNeedsConsentRetry } from "@web/auth/providers/authorization/provider-authorization.storage";
import {
  readProviderSignInError,
  setProviderSignInError,
  subscribeProviderSignInError,
} from "@web/auth/providers/authorization/provider-sign-in-error.store";
import { signInProviderForShortcutLetter } from "@web/auth/providers/sign-in-provider.util";
import { useSignInProviders } from "@web/auth/providers/useSignInProviders";
import { useAppConfigQuery } from "@web/billing/billing.query";
import { formatSignupTrialTitle } from "@web/billing/signup-trial-format.util";
import {
  isGuestMeetingSetupPaidIntent,
  readGuestMeetingSetupDraft,
} from "@web/booking/guest-meeting-setup-draft.util";
import { isMeetingsPathname } from "@web/booking/isMeetingsPathname";
import { useIsEditableFocused } from "@web/common/hooks/useIsEditableFocused";
import { isEditableKeyboardTarget } from "@web/common/utils/form/form.util";
import { isSearchFlagOn } from "@web/common/utils/parse/search-flag.util";
import { AuthButton } from "@web/components/AuthModal/components/AuthButton";
import { SignInProviderButtons } from "@web/components/AuthModal/components/SignInProviderButtons";
import { OverlayPanel } from "@web/components/OverlayPanel/OverlayPanel";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import {
  selectClosedForGuestAuthHandoff,
  selectGuestMeetingSetupActive,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useAppLockReason } from "@web/shortcuts/app-lock";
import { keyboardKey } from "@web/shortcuts/is-bare-letter-key";
import { hasCommandModifier } from "@web/shortcuts/keyboard-modifiers.util";
import { dismissSignupTrialStep } from "./dismiss-signup-trial-step";
import { ForgotPasswordForm } from "./forms/ForgotPasswordForm";
import { LogInForm } from "./forms/LogInForm";
import { ResetPasswordForm } from "./forms/ResetPasswordForm";
import { SignUpForm } from "./forms/SignUpForm";
import { StartTrialStep } from "./forms/StartTrialStep";
import { useAuthFormHandlers } from "./hooks/useAuthFormHandlers";
import {
  type AuthSearch,
  type AuthView,
  useAuthModal,
} from "./hooks/useAuthModal";
import { useSignupTrialBrowserBack } from "./hooks/useSignupTrialBrowserBack";

function getInitialAuthToken(search: AuthSearch): string | undefined {
  const authParam = search.auth?.toLowerCase();

  if (authParam !== "reset") {
    return undefined;
  }

  return search.token;
}

/**
 * Authentication modal with Sign In, Sign Up, and Forgot Password views
 *
 * Features:
 * - Tab navigation between Sign In and Sign Up
 * - Google OAuth integration via redirect-based Google login hook
 * - Email/password forms with Zod validation
 * - Forgot password flow with generic success message
 * - Accessible modal with proper ARIA attributes
 */
const TITLE_CLASS = "font-medium text-2xl text-text leading-tight";

export const AuthModal: FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const trialLengthDays =
    useAppConfigQuery().data?.billing.trialLengthDays ??
    BILLING_PLAN.TRIAL_LENGTH_DAYS;
  const { isOpen, currentView, closeModal, setView } = useAuthModal();
  const isStartTrialView = currentView === "startTrial";
  const trialStartButtonRef = useRef<HTMLButtonElement>(null);
  const trialInitialFocusRef = useRef<HTMLDivElement>(null);
  const startSignupTrial = useCallback(() => {
    trialStartButtonRef.current?.click();
  }, []);
  const dismissSignupTrial = useCallback(
    () => dismissSignupTrialStep(navigate),
    [navigate],
  );
  const dismissSignupTrialAfterCheckout = useCallback(
    () => dismissSignupTrialStep(navigate, { trackAbandon: false }),
    [navigate],
  );
  useSignupTrialBrowserBack(isOpen && isStartTrialView);
  useAppLockReason("authModal", isOpen);
  const providerSignInError = useSyncExternalStore(
    subscribeProviderSignInError,
    readProviderSignInError,
  );
  useEffect(() => {
    if (!isOpen) setProviderSignInError(null);
  }, [isOpen]);
  useAppLockReason("signupTrialStep", isStartTrialView);
  // Consumed once per fresh mount (i.e. once per return from a failed
  // attempt): Google withholds a refresh token on a repeat consent, so a
  // signup that failed after Google-side consent but before Compass finished
  // linking would otherwise fail the exact same way on every retry, forever.
  const [needsConsentRetry] = useState(consumeGoogleAuthNeedsConsentRetry);
  const { available, isLoading, loadingKind, startSignIn } = useSignInProviders(
    {
      signupFlow: currentView === "signUp",
      google: {
        prompt: needsConsentRetry ? "consent" : undefined,
      },
    },
  );
  const isLoginView =
    currentView === "login" || currentView === "loginAfterReset";
  const search = useSearch({ from: "__root__" });
  const authTokenRef = useRef<string | undefined>(undefined);
  const authTokenFromSearch = getInitialAuthToken(search);
  if (authTokenRef.current === undefined && authTokenFromSearch) {
    authTokenRef.current = authTokenFromSearch;
  }
  const authToken = authTokenRef.current;
  const {
    isSubmitting,
    submitError,
    handleSignUp,
    handleLogin,
    handleForgotPassword,
    handleResetPassword,
  } = useAuthFormHandlers({
    currentView,
    closeModal,
    authToken,
    setView,
  });

  const [signUpName, setSignUpName] = useState("");
  // Sign-up opened by "Publish your meeting page" in the guest Meet setup.
  // The draft is kept and resumed after sign-up, so say so up front.
  const guestMeetingSetupActive = useSettingsStore(
    selectGuestMeetingSetupActive,
  );
  const closedForGuestAuthHandoff = useSettingsStore(
    selectClosedForGuestAuthHandoff,
  );
  // The app pathname and explicit first-party publish hand-off survive
  // reload, unlike the transient settings overlay flags. A remembered draft
  // alone must never change a direct Calendar sign-up.
  const isMeetingsApp = isMeetingsPathname(pathname);
  const hasMeetingPublishDraft =
    (isMeetingsApp || isSearchFlagOn(search.meetingPublish)) &&
    readGuestMeetingSetupDraft() != null;
  const signUpForMeetPublish =
    (guestMeetingSetupActive && closedForGuestAuthHandoff) ||
    hasMeetingPublishDraft;
  const signUpForMeetings = isMeetingsApp || signUpForMeetPublish;
  // The emailed AHAB30 link opens sign-up first, then checkout.
  const signUpForOffer =
    isSearchFlagOn(search.checkout) && search.promo === "AHAB30";
  // A Meet page needs a connected calendar to keep bookings off busy times,
  // and an email account can't publish until it confirms its address. So the
  // Meet sign-up leads with the calendar buttons and keeps the email form one
  // click away.
  const [meetEmailSignUpOpen, setMeetEmailSignUpOpen] = useState(false);
  useEffect(() => {
    if (!isOpen || currentView !== "signUp") setMeetEmailSignUpOpen(false);
  }, [currentView, isOpen]);
  // Counted once per view no matter how often the modal is closed and
  // reopened, matching how WelcomeModal dedupes its own step events.
  const openedViewsRef = useRef(new Set<AuthView>());
  const prevViewRef = useRef(currentView);
  // OverlayPanel would otherwise seat the view-switch chip (first focusable).
  const emailInputRef = useRef<HTMLInputElement>(null);
  const pricingLinkRef = useRef<HTMLAnchorElement>(null);
  const isPrimaryAuthView = isLoginView || currentView === "signUp";
  const editableFocused = useIsEditableFocused();
  const showBareLetterShortcutHints = !editableFocused;

  useEffect(() => {
    if (!isOpen || currentView !== "signUp") return;
    if (openedViewsRef.current.has(currentView)) return;
    openedViewsRef.current.add(currentView);
    trackSignupStep("auth_modal_opened", { method: "email" });
  }, [currentView, isOpen]);

  useEffect(() => {
    if (prevViewRef.current !== "signUp" && currentView === "signUp") {
      setSignUpName("");
    }
    prevViewRef.current = currentView;
  }, [currentView]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    if (
      currentView !== "login" &&
      currentView !== "loginAfterReset" &&
      currentView !== "signUp"
    ) {
      return;
    }
    emailInputRef.current?.focus();
  }, [currentView, isOpen]);

  const handleSwitchAuth = useCallback(
    () => setView(currentView === "signUp" ? "login" : "signUp"),
    [currentView, setView],
  );

  // The modal stays up (button in its loading state) until the browser leaves
  // for the provider. Closing it here flashed the bare calendar in between.
  const handleProviderSignIn = startSignIn;

  const navigateToForgotPassword = useCallback(() => {
    setView("forgotPassword");
  }, [setView]);

  const handleBackToSignIn = useCallback(() => {
    setView("login");
  }, [setView]);

  const handleBackToForgotPassword = useCallback(() => {
    setView("forgotPassword");
  }, [setView]);

  const showAuthSwitch =
    !isStartTrialView && (isLoginView || currentView === "signUp");

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (hasCommandModifier(event)) return;
      if (isEditableKeyboardTarget(event)) return;
      const key = keyboardKey(event).toLowerCase();
      if (key === "p" && !isPrimaryAuthView) {
        event.preventDefault();
        pricingLinkRef.current?.click();
        return;
      }
      if (!showAuthSwitch) return;
      const providerKind = signInProviderForShortcutLetter(key, available);
      if (providerKind) {
        event.preventDefault();
        handleProviderSignIn(providerKind);
        return;
      }
      if (key === "u" && isLoginView) {
        event.preventDefault();
        setView("signUp");
        return;
      }
      if (key === "i" && currentView === "signUp") {
        event.preventDefault();
        setView("login");
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [
    available,
    currentView,
    handleProviderSignIn,
    isLoginView,
    isOpen,
    setView,
    isPrimaryAuthView,
    showAuthSwitch,
  ]);

  if (!isOpen) {
    return null;
  }

  const showProviderSignIn =
    !isStartTrialView &&
    currentView !== "resetPassword" &&
    available.length > 0;
  const formError = submitError ?? providerSignInError;
  const showSubmitError =
    formError !== null && (isLoginView || currentView === "signUp");
  const trimmedName = signUpName.trim();
  const title = isStartTrialView
    ? formatSignupTrialTitle(trialLengthDays)
    : currentView === "forgotPassword"
      ? "Reset Password"
      : currentView === "resetPassword"
        ? "Set New Password"
        : currentView === "signUp"
          ? trimmedName
            ? `Nice to meet you, ${trimmedName}`
            : "Nice to meet you"
          : "Hey, welcome back";

  const providerOnlyMeetSignUp =
    currentView === "signUp" &&
    signUpForMeetings &&
    showProviderSignIn &&
    !meetEmailSignUpOpen;

  const providerSignInBlock = showProviderSignIn ? (
    <>
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-sm text-text-muted">or</span>
        <div className="h-px flex-1 bg-border" />
      </div>
      <SignInProviderButtons
        available={available}
        loadingKind={isLoading ? loadingKind : null}
        onSignIn={handleProviderSignIn}
        showShortcutKeys={showBareLetterShortcutHints}
      />
      {currentView === "signUp" ? (
        <p className="text-center text-text-muted text-xs">
          Google and Microsoft will ask to let Compass see and edit your
          calendars. Compass needs that to show your events and keep bookings
          off busy times.
        </p>
      ) : null}
    </>
  ) : null;

  if (isStartTrialView) {
    const leaveTrialCheckoutOrStep = dismissSignupTrial;

    return (
      <OverlayPanel
        align="start"
        anchor="top"
        footer={
          <AuthButton
            className="inline-flex items-center gap-2"
            onClick={dismissSignupTrial}
            type="button"
            variant="link"
          >
            Back
            <ShortcutHint className="pointer-coarse:hidden">Esc</ShortcutHint>
          </AuthButton>
        }
        bodyPaddingClassName="px-4 py-6 sm:p-8"
        initialFocusRef={trialInitialFocusRef}
        onDismiss={leaveTrialCheckoutOrStep}
        onModEnter={startSignupTrial}
        title={title}
        titleClassName={TITLE_CLASS}
        variant="modal"
        widthClassName="w-[min(560px,calc(100vw-2rem))]"
      >
        <StartTrialStep
          initialFocusRef={trialInitialFocusRef}
          onDismiss={dismissSignupTrialAfterCheckout}
          primaryButtonRef={trialStartButtonRef}
        />
      </OverlayPanel>
    );
  }

  return (
    <OverlayPanel
      title={title}
      titleClassName={TITLE_CLASS}
      titleAction={
        showAuthSwitch ? (
          <button
            type="button"
            onClick={handleSwitchAuth}
            className="inline-flex shrink-0 items-center gap-2 rounded-3xl bg-[#c2c6cc] px-4 py-1.5 text-[#1f1f1f] text-xs transition-all hover:bg-[#d1d5da]"
          >
            {isLoginView ? "Sign up" : "Log in"}
            <ShortcutHint
              className="shrink-0"
              visible={showBareLetterShortcutHints}
              reserveSpaceWhenHidden={false}
            >
              {isLoginView ? "U" : "i"}
            </ShortcutHint>
          </button>
        ) : null
      }
      initialFocusRef={emailInputRef}
      onDismiss={closeModal}
      variant="modal"
      widthClassName="w-120"
    >
      <div className="flex w-full flex-col gap-6">
        {currentView === "signUp" && signUpForMeetPublish ? (
          <p className="text-sm text-text-muted">
            Sign up to publish your meeting page. Your settings are saved.
            {isGuestMeetingSetupPaidIntent()
              ? " After publishing, connect Stripe and start your 30-day paid-booking trial if eligible."
              : null}
          </p>
        ) : null}
        {currentView === "signUp" &&
        !signUpForMeetPublish &&
        signUpForMeetings ? (
          <p className="text-sm text-text-muted">
            Create an account for your free booking link. No card needed.
          </p>
        ) : null}
        {currentView === "signUp" && !signUpForMeetings && signUpForOffer ? (
          <p className="text-sm text-text-muted">
            Sign up to get 30% off Compass Pro. Checkout is next.
          </p>
        ) : null}
        {currentView === "signUp" && !signUpForMeetings && !signUpForOffer ? (
          <p className="text-sm text-text-muted">
            Compass Calendar is free. No card or trial required.
          </p>
        ) : null}
        {providerOnlyMeetSignUp ? (
          <div className="flex w-full flex-col gap-6">
            <SignInProviderButtons
              available={available}
              loadingKind={isLoading ? loadingKind : null}
              onSignIn={handleProviderSignIn}
              showShortcutKeys={showBareLetterShortcutHints}
            />
            <p className="text-center text-text-muted text-xs">
              Google and Microsoft will ask to let Compass see and edit your
              calendars. Compass needs that to keep bookings off busy times.
            </p>
            <AuthButton
              onClick={() => setMeetEmailSignUpOpen(true)}
              type="button"
              variant="link"
            >
              Sign up with email instead
            </AuthButton>
          </div>
        ) : null}
        {currentView === "signUp" && !providerOnlyMeetSignUp ? (
          <div
            className={classNames(
              "flex w-full flex-col gap-6",
              showProviderSignIn && "max-sm:flex-col-reverse",
            )}
          >
            <SignUpForm
              onSubmit={handleSignUp}
              onNameChange={setSignUpName}
              isSubmitting={isSubmitting}
              emailInputRef={emailInputRef}
            />
            {showSubmitError ? (
              <p className="text-center text-error text-sm" role="alert">
                {formError}
              </p>
            ) : null}
            {providerSignInBlock}
          </div>
        ) : null}
        {isLoginView && (
          <LogInForm
            onSubmit={handleLogin}
            onForgotPassword={navigateToForgotPassword}
            isSubmitting={isSubmitting}
            emailInputRef={emailInputRef}
            statusMessage={
              currentView === "loginAfterReset"
                ? "Password reset successful. Log in with your new password."
                : null
            }
          />
        )}
        {currentView === "forgotPassword" && (
          <ForgotPasswordForm
            onSubmit={handleForgotPassword}
            onBackToSignIn={handleBackToSignIn}
            isSubmitting={isSubmitting}
          />
        )}
        {currentView === "resetPassword" && (
          <ResetPasswordForm
            onSubmit={handleResetPassword}
            onBackToForgotPassword={handleBackToForgotPassword}
            isSubmitting={isSubmitting}
            error={submitError}
          />
        )}
        {currentView !== "signUp" && showSubmitError ? (
          <p className="text-center text-error text-sm" role="alert">
            {formError}
          </p>
        ) : null}
        {isLoginView ? providerSignInBlock : null}
        {currentView === "signUp" ? (
          <p className="text-center text-text-muted text-xs">
            Signing up also gets you occasional product emails. Unsubscribe
            anytime.
          </p>
        ) : null}
        {!isPrimaryAuthView ||
        (currentView === "signUp" && signUpForMeetPublish) ? (
          <div className="flex w-full justify-center">
            <button
              type="button"
              onClick={closeModal}
              className="c-focus-ring inline-flex items-center rounded-md px-2 py-1 text-text-muted text-xs hover:bg-surface-overlay hover:text-text"
            >
              {currentView === "signUp" && signUpForMeetPublish
                ? "Back to meeting setup"
                : "Back"}
              <ShortcutHint className="ml-2">Esc</ShortcutHint>
            </button>
          </div>
        ) : null}
        <div className="flex items-center justify-center text-center text-text-muted text-xs">
          {!isPrimaryAuthView ? (
            <>
              <a
                ref={pricingLinkRef}
                href="https://compasscalendar.com/pricing"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-text hover:underline"
              >
                Pricing
                <ShortcutHint visible={showBareLetterShortcutHints}>
                  P
                </ShortcutHint>
              </a>
              <DotIcon size={26} />
            </>
          ) : null}
          <a
            href="https://www.compasscalendar.com/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text hover:underline"
          >
            Terms
          </a>
          <DotIcon size={26} />
          <a
            href="https://www.compasscalendar.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text hover:underline"
          >
            Privacy
          </a>
        </div>
      </div>
    </OverlayPanel>
  );
};
