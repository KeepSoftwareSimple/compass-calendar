import { type FC, type RefObject } from "react";
import { TrialStartAsk } from "@web/billing/TrialStartAsk";

type StartTrialStepProps = {
  onDismiss: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
  primaryButtonRef?: RefObject<HTMLButtonElement | null>;
};

export const StartTrialStep: FC<StartTrialStepProps> = ({
  onDismiss,
  initialFocusRef,
  primaryButtonRef,
}) => (
  <TrialStartAsk
    initialFocusRef={initialFocusRef}
    onTrialStarted={onDismiss}
    primaryButtonRef={primaryButtonRef}
    trackSignupView
  />
);
