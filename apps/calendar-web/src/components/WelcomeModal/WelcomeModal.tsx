import { EnvelopeSimpleIcon } from "@phosphor-icons/react/dist/csr/EnvelopeSimple";
import classNames from "classnames";
import { type Ref, useContext, useEffect, useRef, useState } from "react";
import { type ProviderKind } from "@core/types/sync/identity.contracts";
import { SessionContext } from "@web/auth/compass/session/session.context";
import { trackSignupStartedAtClick } from "@web/auth/posthog/signup-funnel";
import { track } from "@web/auth/posthog/track";
import {
  CONTINUE_WITH_LABEL,
  SIGN_IN_SHORTCUT_KEY,
  signInProviderForShortcutLetter,
} from "@web/auth/providers/sign-in-provider.util";
import { useIsProviderAvailable } from "@web/auth/providers/useIsProviderAvailable";
import { useSignInProviders } from "@web/auth/providers/useSignInProviders";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";
import { MODAL_DISMISS_MS } from "@web/common/constants/motion.constants";
import { useDismissTransition } from "@web/common/hooks/useDismissTransition";
import { AuthChoiceButton } from "@web/components/AuthModal/components/AuthChoiceButton";
import { MicrosoftButton } from "@web/components/AuthModal/components/MicrosoftButton";
import { SIGN_IN_BUTTONS } from "@web/components/AuthModal/components/SignInProviderButtons";
import { useAuthModal } from "@web/components/AuthModal/hooks/useAuthModal";
import { OverlayPanel } from "@web/components/OverlayPanel/OverlayPanel";
import { hasPlayDeepLink } from "@web/components/ShortcutShowcase/play-link";
import { shortcutShowcaseActions } from "@web/components/ShortcutShowcase/showcase.store";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { keyboardKey } from "@web/shortcuts/is-bare-letter-key";
import { hasCommandModifier } from "@web/shortcuts/keyboard-modifiers.util";
import { PixelPirate } from "./PixelPirate";
import { useFaqDisclosure } from "./useFaqDisclosure";
import { useWelcomeJumpShortcuts } from "./useWelcomeJumpShortcuts";
import { WelcomeFaqList } from "./WelcomeFaqList";
import { WelcomeLinks } from "./WelcomeLinks";
import { welcomeGuideActions } from "./welcome.guide.store";
import {
  hasSeenWelcome,
  isWelcomeOnboardingPathBlockedFromWindow,
  markWelcomeSeen,
} from "./welcome.modal.util";
import {
  FREE_CALENDAR_SIGNUP_TERMS,
  welcomeSignupPrimaryProvider,
} from "./welcome-account-choice.util";
import {
  emitWelcomeIntroAnalyticsOnce,
  emitWelcomeStepViewedOnce,
} from "./welcome-analytics.util";
import { shouldDelegateEnterToWelcomePrimary } from "./welcome-modal-enter.util";
import {
  nextWelcomeStep,
  previousWelcomeStep,
  type WelcomeStep,
} from "./welcome-steps";

const PRIMARY_CTA_CLASS =
  "c-button c-button-primary inline-flex h-10 w-full items-center justify-center rounded-xs data-busy:pointer-events-none data-busy:opacity-60";
const COMPACT_PILL_CLASS =
  "group c-button-compact c-button-secondary rounded-3xl px-4 py-1.5 text-xs data-busy:pointer-events-none data-busy:opacity-60";
const QUIET_TEXT_CTA_CLASS =
  "group inline-flex items-center justify-center gap-2 bg-transparent px-0 py-1 text-sm text-text-muted underline-offset-4 hover:text-text hover:underline data-busy:pointer-events-none data-busy:opacity-60";

const BUSY_INERT_CLASS = "data-busy:pointer-events-none data-busy:opacity-60";
const HOVER_HINT_CLASS =
  "opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none";

export function WelcomeModal() {
  const { authenticated } = useContext(SessionContext);
  const { openModal, isOpen: isAuthModalOpen } = useAuthModal();
  const { available, isLoading, startSignIn } = useSignInProviders({
    signupFlow: true,
  });
  const hasSignInProviders = available.length > 0;
  const isMicrosoftSignInAvailable = useIsProviderAvailable(
    "microsoft",
    "signIn",
  );
  const isMicrosoftConnectAvailable = useIsProviderAvailable(
    "microsoft",
    "connect",
  );
  const showMicrosoftConnectCta =
    isMicrosoftConnectAvailable && !isMicrosoftSignInAvailable;
  // A ?play= deep link goes straight to the practice game. This initializer
  // runs before ShowcasePlayLink's consume effect can mark welcome seen, so
  // the param itself has to keep this modal closed.
  const [isOpen, setIsOpen] = useState(
    () =>
      !authenticated &&
      !hasSeenWelcome() &&
      !hasPlayDeepLink() &&
      !isWelcomeOnboardingPathBlockedFromWindow(),
  );
  const [step, setStep] = useState<WelcomeStep>(1);
  const accountBackStep = useRef<WelcomeStep>(1);
  const { closing, beginDismiss, cancelDismiss } =
    useDismissTransition(MODAL_DISMISS_MS);
  // Suppress OverlayPanel's unmount restore when handing off to Auth — Auth
  // seats its own focus; restoring the underlay first causes a focus flash.
  const skipFocusRestoreRef = useRef(false);
  // openModal() only schedules a URL update. Keep this overlay up until
  // Auth actually opens so the calendar does not flash through the gap.
  // hidingForAuthRef still blocks Explore and shortcuts during that wait.
  const hidingForAuthRef = useRef(false);
  const providerHandoffRef = useRef(false);
  // The refs above decide behavior without re-rendering. This mirror gives
  // the buttons a visible busy state on the very first click, so nobody
  // clicks "Log in" three times while the auth modal is still on its way.
  const [handingOff, setHandingOff] = useState(false);
  // Each screen has one primary button, and Enter is its native activation.
  const primaryRef = useRef<HTMLButtonElement>(null);
  const signupPrimaryProvider = welcomeSignupPrimaryProvider(available);
  const secondarySignInProviders = signupPrimaryProvider
    ? available.filter((kind) => kind !== signupPrimaryProvider)
    : available;
  const faq = useFaqDisclosure();
  // FAQ digits only toggle FAQ on the screen that shows it; the rest no-op until
  // the footer links mount on the last screen.
  useWelcomeJumpShortcuts(step === 2 ? faq.toggleAt : undefined);

  // The auth modal's openness lives in the URL (?auth=), so the welcome
  // screen simply hides while it is open and reappears when the browser
  // back button (or Escape) removes the param again.
  const visible = isOpen && !isAuthModalOpen && !authenticated;

  useEffect(() => {
    if (isAuthModalOpen) return;
    hidingForAuthRef.current = false;
    setHandingOff(false);
  }, [isAuthModalOpen]);

  useEffect(() => {
    if (isLoading) return;
    providerHandoffRef.current = false;
    setHandingOff(false);
  }, [isLoading]);

  useEffect(() => {
    if (visible) {
      skipFocusRestoreRef.current = false;
      emitWelcomeIntroAnalyticsOnce();
    }
  }, [visible]);

  // Each screen seats its own primary button (OverlayPanel only seats focus
  // once, on mount) so Enter keeps meaning "the obvious next thing", and
  // counts as viewed once per tab session no matter how often Back revisits it.
  useEffect(() => {
    if (!visible) return;
    primaryRef.current?.focus();
    emitWelcomeStepViewedOnce(step);
  }, [step, visible]);

  useEffect(() => {
    welcomeGuideActions.setFirstVisitOpen(visible);
    return () => welcomeGuideActions.setFirstVisitOpen(false);
  }, [visible]);

  if (!visible) return null;

  // Auth handoffs win over everything else. The explore fade (`closing`) is
  // not one of them: a login during that fade must still cancel the pending
  // practice start, so only the step and explore actions check it.
  const isAuthHandoffInFlight = () =>
    hidingForAuthRef.current || providerHandoffRef.current;
  const isAuthShortcutBlocked = () => isAuthHandoffInFlight() || isLoading;
  const navigationBusy = closing || handingOff;
  const authActionBusy = navigationBusy || isLoading;
  // Not `disabled`: that would blur the focused primary button and drop the
  // wrapper's shortcut layer and the focus trap. Pointer-events off is enough
  // to make repeat clicks inert while the keyboard keeps working.
  const navigationBusyProps = {
    "aria-busy": navigationBusy,
    "data-busy": navigationBusy ? "" : undefined,
  } as const;
  const authBusyProps = {
    "aria-busy": authActionBusy,
    "data-busy": authActionBusy ? "" : undefined,
  } as const;

  const advance = () => {
    if (closing || isAuthHandoffInFlight()) return;
    accountBackStep.current = 2;
    setStep(nextWelcomeStep);
  };

  // Escape, backdrop and the Back button all step back one screen. On the
  // first screen they do nothing: a stray Escape must not drop a first-time
  // visitor into the practice game before they chose anything.
  const goBack = () => {
    if (closing || isAuthHandoffInFlight()) return;
    setStep((current) =>
      current === 3 ? accountBackStep.current : previousWelcomeStep(current),
    );
  };

  // Fade the backdrop and gently scale the panel before unmounting, so the
  // first reveal of the sidebar underneath feels smooth rather than abrupt.
  const explore = () => {
    if (closing || isAuthHandoffInFlight()) return;
    skipFocusRestoreRef.current = true;
    markWelcomeSeen("explore");
    track("welcome_modal_dismissed", { cta: "explore" });
    // The welcome backdrop settles into the takeover's solid background, and
    // both surfaces swap in one render, so the week never shows in between.
    beginDismiss(() => {
      shortcutShowcaseActions.startFromWelcome();
      welcomeGuideActions.setFirstVisitOpen(false);
      setIsOpen(false);
    });
  };

  const openGuestCalendar = () => {
    if (closing || isAuthHandoffInFlight()) return;
    markWelcomeSeen("guest_calendar");
    track("welcome_modal_dismissed", { cta: "guest_calendar" });
    beginDismiss(() => {
      welcomeGuideActions.setFirstVisitOpen(false);
      setIsOpen(false);
    });
  };

  const beginAuthHandoff = () => {
    skipFocusRestoreRef.current = true;
    hidingForAuthRef.current = true;
    setHandingOff(true);
    cancelDismiss();
  };

  const handOffToAuth = (cta: "log_in" | "sign_up") => {
    // A repeat click while the auth modal is on its way must not open it twice.
    if (isAuthShortcutBlocked()) return;
    beginAuthHandoff();
    markWelcomeSeen(cta);
    if (cta === "sign_up") {
      void trackSignupStartedAtClick("welcome_modal");
    }
    track("welcome_modal_dismissed", { cta });
    openModal(cta === "log_in" ? "login" : "signUp");
  };

  const handOffToProvider = (kind: ProviderKind) => {
    if (isAuthShortcutBlocked()) return;
    // Stay mounted: OAuth is a redirect, and a provider-side error must not
    // hide welcome for the rest of the session. Ignore Explore while it loads.
    skipFocusRestoreRef.current = true;
    providerHandoffRef.current = true;
    setHandingOff(true);
    cancelDismiss();
    markWelcomeSeen(`sign_up_${kind}`);
    track("welcome_modal_dismissed", { cta: `sign_up_${kind}` });
    void trackSignupStartedAtClick(`welcome_modal_${kind}`);
    startSignIn(kind);
  };

  const handleShortcutKey = (e: React.KeyboardEvent) => {
    // A held Enter auto-repeats native button clicks, which would blast
    // through all three screens and into signup. Only the first press counts.
    if (e.key === "Enter" && (e.repeat || closing)) {
      e.preventDefault();
      return;
    }
    if (
      e.key === "Enter" &&
      (step === 1 || step === 2 || step === 3) &&
      shouldDelegateEnterToWelcomePrimary(
        document.activeElement,
        primaryRef.current,
      )
    ) {
      if (isAuthShortcutBlocked() || closing) return;
      e.preventDefault();
      if (step === 3) {
        if (signupPrimaryProvider) {
          handOffToProvider(signupPrimaryProvider);
        } else {
          handOffToAuth("sign_up");
        }
      } else if (step === 1) {
        openGuestCalendar();
      } else {
        advance();
      }
      return;
    }
    if (isAuthShortcutBlocked()) return;
    if (hasCommandModifier(e)) return;
    const key = keyboardKey(e).toLowerCase();
    if (key === "i") {
      e.preventDefault();
      handOffToAuth("log_in");
      return;
    }
    if (step === 3 && key === "s") {
      e.preventDefault();
      openGuestCalendar();
      return;
    }
    if (step !== 3) return;
    const providerKind = signInProviderForShortcutLetter(key, available);
    if (providerKind) {
      e.preventDefault();
      handOffToProvider(providerKind);
    } else if (key === "m" && showMicrosoftConnectCta) {
      e.preventDefault();
      handOffToAuth("sign_up");
    } else if (key === "u") {
      e.preventDefault();
      handOffToAuth("sign_up");
    }
  };

  // On the account-choice screen the shortcut chips wait for hover or
  // keyboard focus, so the choice reads calmly. The keys work either way.
  const choiceHintClass = step === 3 ? HOVER_HINT_CLASS : undefined;

  const renderProviderChoice = (
    kind: ProviderKind,
    shortcutKey: string,
    ref?: Ref<HTMLButtonElement>,
  ) => {
    const ProviderButton = SIGN_IN_BUTTONS[kind];
    return (
      <ProviderButton
        key={kind}
        ref={ref}
        label={CONTINUE_WITH_LABEL[kind]}
        onClick={() => handOffToProvider(kind)}
        busy={authActionBusy}
        className={BUSY_INERT_CLASS}
        shortcutKey={shortcutKey}
        shortcutClassName={HOVER_HINT_CLASS}
      />
    );
  };

  const renderEmailChoice = (
    shortcutKey: string,
    ref?: Ref<HTMLButtonElement>,
  ) => (
    <AuthChoiceButton
      ref={ref}
      icon={<EnvelopeSimpleIcon size={18} weight="bold" />}
      label="Continue with email"
      onClick={() => handOffToAuth("sign_up")}
      busy={authActionBusy}
      className={BUSY_INERT_CLASS}
      shortcutKey={shortcutKey}
      shortcutClassName={HOVER_HINT_CLASS}
    />
  );

  return (
    <OverlayPanel
      align="start"
      anchor="top"
      ariaLabel="Welcome to Compass Calendar"
      backdropClassName="overflow-y-auto py-8"
      closing={closing}
      closeToSolid
      initialFocusRef={primaryRef}
      onDismiss={goBack}
      onKeyDown={handleShortcutKey}
      skipFocusRestoreRef={skipFocusRestoreRef}
      widthClassName="w-120"
    >
      <div className="flex w-full flex-col gap-6">
        {/* Top row: pirate top-left, Log in top-right, on every screen so a
            returning user is never walked through the pitch. Back sits
            beside Log in once there is a previous screen. */}
        <div className="flex items-center justify-between">
          <div className="group relative flex items-center">
            <PixelPirate className="h-14 w-14 shrink-0" />
            <div className="pointer-events-none absolute left-full ml-1 flex -translate-x-1 items-center opacity-0 transition-all duration-200 ease-out group-focus-within:translate-x-0 group-focus-within:opacity-100 group-hover:translate-x-0 group-hover:opacity-100">
              <span
                aria-hidden
                className="h-0 w-0 border-y-4 border-y-transparent border-r-4 border-r-surface-overlay"
              />
              <span className="whitespace-nowrap rounded-lg bg-surface-overlay px-3 py-1 font-retro text-base text-text">
                No signup required
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={goBack}
                className={COMPACT_PILL_CLASS}
                {...navigationBusyProps}
              >
                Back
                <ShortcutHint className={classNames("ml-2", choiceHintClass)}>
                  Esc
                </ShortcutHint>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => handOffToAuth("log_in")}
              className={COMPACT_PILL_CLASS}
              {...authBusyProps}
            >
              Log in
              <ShortcutHint className={classNames("ml-2", choiceHintClass)}>
                i
              </ShortcutHint>
            </button>
          </div>
        </div>

        {step === 1 && (
          <div className="c-welcome-step-in flex w-full flex-col gap-6">
            <div className="flex w-full flex-col gap-2">
              <h1 className="font-medium text-2xl text-text leading-tight">
                The fast calendar
              </h1>
              <p className="text-text-muted">
                Click a time to add an event. Drag it when plans change. Use
                shortcuts when you want to go faster.
              </p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <button
                type="button"
                ref={primaryRef}
                onClick={openGuestCalendar}
                className={PRIMARY_CTA_CLASS}
                {...navigationBusyProps}
              >
                Open guest calendar
              </button>
              <p className="text-center text-text-muted text-xs">
                No account needed. Guest events stay in this browser.
              </p>
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
                <button
                  type="button"
                  className={QUIET_TEXT_CTA_CLASS}
                  onClick={explore}
                  {...navigationBusyProps}
                >
                  Try a practice round
                </button>
                <button
                  type="button"
                  className={QUIET_TEXT_CTA_CLASS}
                  onClick={() => {
                    if (navigationBusy) return;
                    accountBackStep.current = 1;
                    setStep(3);
                  }}
                  {...navigationBusyProps}
                >
                  Connect my calendar
                </button>
                <button
                  type="button"
                  className={QUIET_TEXT_CTA_CLASS}
                  onClick={advance}
                  {...navigationBusyProps}
                >
                  How it works
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="c-welcome-step-in flex w-full flex-col gap-6">
            <div className="flex w-full flex-col gap-2">
              <h2 className="font-medium text-2xl text-text leading-tight">
                How Compass Calendar works
              </h2>
            </div>
            <WelcomeFaqList
              expanded={faq.expanded}
              flashedKey={null}
              onToggle={faq.toggle}
            />
            <p className="text-sm text-text-muted">
              Need a booking link?{" "}
              <a
                href={meetingSetupRootHref()}
                className="text-text underline underline-offset-4 hover:text-text-lightest"
                onClick={() => {
                  markWelcomeSeen("meetings");
                  track("welcome_modal_dismissed", { cta: "meetings" });
                }}
              >
                Get one free with Compass Meetings
              </a>
            </p>
            <div className="flex w-full flex-col items-center gap-3">
              <button
                type="button"
                ref={primaryRef}
                onClick={advance}
                className={PRIMARY_CTA_CLASS}
                {...navigationBusyProps}
              >
                Next
                <ShortcutHint className="ml-2">Enter</ShortcutHint>
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="c-welcome-step-in flex w-full flex-col gap-6">
            <div className="flex w-full flex-col gap-2">
              <h2 className="font-medium text-2xl text-text leading-tight">
                Let's get started
              </h2>
              <p className="text-text-muted">
                Connect your calendar, or try Compass without an account.
              </p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              {signupPrimaryProvider ? (
                <>
                  {renderProviderChoice(
                    signupPrimaryProvider,
                    "Enter",
                    primaryRef,
                  )}
                  <p className="text-center text-text-muted text-xs">
                    {FREE_CALENDAR_SIGNUP_TERMS}
                  </p>
                </>
              ) : (
                renderEmailChoice("Enter", primaryRef)
              )}
              {secondarySignInProviders.map((kind) =>
                renderProviderChoice(kind, SIGN_IN_SHORTCUT_KEY[kind]),
              )}
              {showMicrosoftConnectCta ? (
                <>
                  <MicrosoftButton
                    label={CONTINUE_WITH_LABEL.microsoft}
                    onClick={() => handOffToAuth("sign_up")}
                    busy={authActionBusy}
                    className={BUSY_INERT_CLASS}
                    shortcutKey="M"
                    shortcutClassName={HOVER_HINT_CLASS}
                  />
                  <p className="text-center text-text-muted text-xs">
                    Create an account, then connect Microsoft from Settings.
                  </p>
                </>
              ) : null}
              {hasSignInProviders ? renderEmailChoice("U") : null}
              <button
                type="button"
                onClick={openGuestCalendar}
                className={QUIET_TEXT_CTA_CLASS}
                {...navigationBusyProps}
              >
                Continue as guest
                <ShortcutHint className={classNames("ml-2", HOVER_HINT_CLASS)}>
                  S
                </ShortcutHint>
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <WelcomeLinks flashedKey={null} variant="accountChoice" />
        )}
      </div>
    </OverlayPanel>
  );
}
