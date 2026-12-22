import { type FC, useEffect, useRef } from "react";
import { track } from "@web/auth/posthog/track";
import { useStripePublishableKey } from "@web/billing/billing.query";
import { setBillingGateOwnsScreen } from "@web/billing/billing-gate-attention";
import { shouldTrackBillingGateShown } from "@web/billing/billing-gate-shown-once";
import {
  checkoutPanelActions,
  selectCheckoutPanelOpen,
  useCheckoutPanelStore,
} from "@web/billing/checkout-panel.store";
import {
  EMBEDDED_CHECKOUT_PANEL_CLASSNAME,
  EmbeddedCheckoutPanel,
} from "@web/billing/EmbeddedCheckoutPanel";
import { TrialStartAsk } from "@web/billing/TrialStartAsk";
import { focusOnPointerEnter } from "@web/common/utils/focus-on-pointer-enter";
import { deferGoogleReconnectToastIfVisible } from "@web/common/utils/toast/google-reconnect.toast";
import { deferProviderDelayedToastIfVisible } from "@web/common/utils/toast/provider-delayed.toast";
import { OverlayPanel } from "@web/components/OverlayPanel/OverlayPanel";
import { PixelPirateScouting } from "@web/components/WelcomeModal/PixelPirateScouting";
import { settingsActions } from "@web/settings/settings.store";
import { useAppLockReason } from "@web/shortcuts/app-lock";

type BillingGateModalProps = {
  status: string;
};

/**
 * App-lock overlay for signed-in users who cannot write (awaiting checkout,
 * expired, canceled). Escape and the backdrop do nothing while the ask is
 * showing; once Checkout is open, Back (and Escape) return to the buttons.
 */
export const BillingGateModal: FC<BillingGateModalProps> = ({ status }) => {
  useAppLockReason("billingGate", true);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);
  const trialInitialFocusRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef(false);
  const isCheckoutOpen = useCheckoutPanelStore(selectCheckoutPanelOpen);
  const publishableKey = useStripePublishableKey();

  const isAwaitingCheckout = status === "awaiting_checkout";
  const title = isAwaitingCheckout
    ? "Finish starting your trial"
    : "Subscribe to keep using Compass";
  const body = isAwaitingCheckout
    ? null
    : "Your trial has ended. Subscribe to keep editing your calendar. Your Compass Meetings booking page stays free. Your paid plan starts when you complete checkout.";
  const primaryLabel = isAwaitingCheckout ? null : "Subscribe";

  useEffect(() => {
    if (shownRef.current || !shouldTrackBillingGateShown(status)) {
      return;
    }
    shownRef.current = true;
    track("billing_gate_shown", { status });
  }, [status]);

  useEffect(() => {
    setBillingGateOwnsScreen(true);
    deferGoogleReconnectToastIfVisible();
    deferProviderDelayedToastIfVisible();
    return () => setBillingGateOwnsScreen(false);
  }, []);

  const openCheckout = () => {
    track("billing_gate_cta_clicked", { cta: "checkout" });
    checkoutPanelActions.open(null);
  };

  return (
    <OverlayPanel
      align="center"
      ariaLabel={title}
      backdropClassName={isCheckoutOpen ? "overflow-y-auto" : undefined}
      initialFocusRef={trialInitialFocusRef}
      onModEnter={
        isCheckoutOpen ? undefined : () => primaryButtonRef.current?.click()
      }
      onDismiss={isCheckoutOpen ? checkoutPanelActions.close : undefined}
      panelClassName={EMBEDDED_CHECKOUT_PANEL_CLASSNAME}
      restoreFocus={() => {
        trialInitialFocusRef.current?.focus({ preventScroll: true });
      }}
      bodyPaddingClassName="px-4 py-6 sm:p-8"
      widthClassName={
        isCheckoutOpen ? "w-[min(560px,calc(100vw-2rem))]" : "w-120"
      }
    >
      {isCheckoutOpen && publishableKey ? (
        <EmbeddedCheckoutPanel
          onBack={checkoutPanelActions.close}
          publishableKey={publishableKey}
        />
      ) : isAwaitingCheckout ? (
        <TrialStartAsk
          initialFocusRef={trialInitialFocusRef}
          primaryButtonRef={primaryButtonRef}
          showMascot
          showTitle
          title={title}
        />
      ) : (
        <div className="flex w-full flex-col items-center gap-4">
          <PixelPirateScouting className="h-14 w-14" />
          <h1 className="font-medium text-xl">{title}</h1>
          <p className="text-sm text-text-muted">{body}</p>
          <div className="mt-2 flex w-full flex-col gap-2">
            <button
              ref={primaryButtonRef}
              className="c-button c-button-primary c-button-elevated inline-flex items-center justify-center rounded-xs px-6 py-2"
              onClick={openCheckout}
              onPointerEnter={focusOnPointerEnter}
              type="button"
            >
              {primaryLabel}
            </button>
            <button
              className="c-button c-button-secondary inline-flex items-center justify-center rounded-xs px-6 py-2"
              onClick={() => settingsActions.openSettings("booking")}
              type="button"
            >
              Manage free booking link
            </button>
          </div>
        </div>
      )}
    </OverlayPanel>
  );
};
