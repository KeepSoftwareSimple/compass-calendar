import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FC, type RefObject, useEffect, useRef } from "react";
import { BILLING_PLAN } from "@core/constants/billing.constants";
import { BillingApi } from "@web/api/billing.api";
import { getApiErrorMessage } from "@web/api/util/api.util";
import { EmailConfirmationRequiredNotice } from "@web/auth/EmailConfirmationRequiredNotice";
import { isEmailConfirmationRequiredError } from "@web/auth/email-confirmation-required.util";
import {
  trackTrialStepCompleted,
  trackTrialStepViewed,
} from "@web/auth/posthog/signup-funnel";
import {
  billingQueryKeys,
  useAppConfigQuery,
} from "@web/billing/billing.query";
import { tryMigrateWhenWritable } from "@web/billing/complete-checkout-session";
import { OVERLAY_LETTER_SHORTCUT } from "@web/billing/overlay-letter-shortcut";
import {
  clearSignupTrialMethod,
  readSignupTrialMethod,
} from "@web/billing/signup-trial.util";
import { formatTrialStepWriteLead } from "@web/billing/signup-trial-format.util";
import { consumeTrialStepTrigger } from "@web/billing/trial-step-request";
import { focusOnPointerEnter } from "@web/common/utils/focus-on-pointer-enter";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import { PixelPirateScouting } from "@web/components/WelcomeModal/PixelPirateScouting";
import { isPlainEnterKey } from "@web/shortcuts/keyboard-modifiers.util";
import { START_TRIAL_SHORTCUT_KEY } from "@web/shortcuts/notice-focus/useNoticeActionShortcut";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";

export const TRIAL_START_PRIMARY_LABEL = "Start trial";

type TrialStartAskProps = {
  /** Gate modal shows its own title; signup uses AuthModal title. */
  showTitle?: boolean;
  title?: string;
  onTrialStarted?: () => void;
  primaryButtonRef?: RefObject<HTMLButtonElement | null>;
  showMascot?: boolean;
  trackSignupView?: boolean;
  /** OverlayPanel seats focus here so plain Enter does not activate Start. */
  initialFocusRef?: RefObject<HTMLElement | null>;
};

/**
 * One-button trial ask shared by signup, the billing gate, and Settings.
 * Starts a server-side trial without opening Stripe Checkout.
 */
export const TrialStartAsk: FC<TrialStartAskProps> = ({
  showTitle = false,
  title,
  onTrialStarted,
  primaryButtonRef,
  showMascot = false,
  trackSignupView = false,
  initialFocusRef,
}) => {
  const queryClient = useQueryClient();
  const configQuery = useAppConfigQuery();
  const trialLengthDays =
    configQuery.data?.billing.trialLengthDays ?? BILLING_PLAN.TRIAL_LENGTH_DAYS;
  const viewedRef = useRef(false);
  const writeLeadRef = useRef(consumeTrialStepTrigger() === "write");

  useEffect(() => {
    if (!trackSignupView || viewedRef.current) return;
    viewedRef.current = true;
    trackTrialStepViewed({
      source: "signup_trial_step",
      method: readSignupTrialMethod(),
    });
  }, [trackSignupView]);

  const trial = useMutation({
    mutationFn: BillingApi.startTrial,
    onSuccess: (status) => {
      queryClient.setQueryData(billingQueryKeys.status, status);
      void queryClient.invalidateQueries({
        queryKey: billingQueryKeys.subscription,
      });
      if (!status.isReadOnly) {
        tryMigrateWhenWritable(queryClient);
        if (trackSignupView) {
          trackTrialStepCompleted({
            source: "signup_trial_step",
            method: readSignupTrialMethod(),
          });
          clearSignupTrialMethod();
        }
      }
      onTrialStarted?.();
    },
  });
  const activationInFlight = useRef(false);
  const startTrial = () => {
    if (activationInFlight.current) return;
    activationInFlight.current = true;
    void trial
      .mutateAsync()
      .catch(() => undefined)
      .finally(() => {
        activationInFlight.current = false;
      });
  };

  useAppShortcut(START_TRIAL_SHORTCUT_KEY, startTrial, OVERLAY_LETTER_SHORTCUT);

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div
        ref={initialFocusRef as RefObject<HTMLDivElement>}
        aria-hidden
        className="sr-only outline-none"
        tabIndex={-1}
      />
      {showMascot ? <PixelPirateScouting className="h-14 w-14" /> : null}
      {showTitle && title ? (
        <h1 className="font-medium text-xl">{title}</h1>
      ) : null}
      {writeLeadRef.current ? (
        <p className="w-full text-center text-sm text-text">
          {formatTrialStepWriteLead(trialLengthDays)}
        </p>
      ) : null}
      <p className="w-full text-center text-sm text-text-muted">
        No card required. Your trial ends automatically after {trialLengthDays}{" "}
        days. Compass Calendar stays free. Subscribe to keep paid Meetings
        features.
      </p>
      {trial.isError ? (
        isEmailConfirmationRequiredError(trial.error) ? (
          <EmailConfirmationRequiredNotice
            message={
              getApiErrorMessage(trial.error) ??
              "Confirm your email before starting a trial."
            }
          />
        ) : (
          <p className="text-sm text-text" role="alert">
            {getApiErrorMessage(trial.error) ||
              "Could not start your trial. Try again."}
          </p>
        )
      ) : null}
      <div className="mt-2 flex w-full flex-col gap-2">
        <button
          ref={primaryButtonRef}
          className="c-button c-button-primary c-button-elevated inline-flex items-center justify-center rounded-xs px-6 py-2"
          disabled={trial.isPending}
          onClick={startTrial}
          onKeyDown={(event) => {
            if (isPlainEnterKey(event)) {
              event.preventDefault();
            }
          }}
          onPointerEnter={focusOnPointerEnter}
          type="button"
        >
          {TRIAL_START_PRIMARY_LABEL}
          <ShortcutHint className="ml-2 pointer-coarse:hidden">
            {START_TRIAL_SHORTCUT_KEY}
          </ShortcutHint>
          <ShortcutKeys className="ml-2" keys={["Mod", "Enter"]} />
        </button>
      </div>
    </div>
  );
};
