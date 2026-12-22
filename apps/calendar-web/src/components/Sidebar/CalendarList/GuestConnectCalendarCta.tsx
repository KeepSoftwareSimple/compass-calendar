import { type FC } from "react";
import { hasUserEverAuthenticated } from "@web/auth/compass/state/auth.state.util";
import { ConnectProviderChooser } from "@web/auth/providers/ConnectProviderChooser";
import { CONNECT_THE_CALENDAR_YOU_USE } from "@web/auth/providers/provider-copy.util";
import { useAvailableSignInProviders } from "@web/auth/providers/useAvailableSignInProviders";
import { useAppConfigQuery } from "@web/billing/billing.query";
import { welcomeTrialCardTermsLine } from "@web/components/WelcomeModal/welcome-account-choice.util";

/**
 * Guests had no visible way to connect from the calendar itself: the only
 * button hid in the device-only row's hover tooltip, and the bottom notice
 * waited for a first event most guests never made. This keeps one plain
 * connect button at the top of the calendar list for every guest.
 */
export const GuestConnectCalendarCta: FC = () => {
  const trialLengthDays = useAppConfigQuery().data?.billing.trialLengthDays;
  // A returning user who signed out is logging back in, not starting a trial.
  const isNewVisitor = !hasUserEverAuthenticated();
  // Without a configured provider the chooser renders nothing, so the trial
  // line would float alone.
  if (useAvailableSignInProviders().length === 0) return null;

  return (
    <div className="mb-3 flex flex-col">
      <ConnectProviderChooser
        idleLabel={CONNECT_THE_CALENDAR_YOU_USE}
        signupFlow={isNewVisitor}
        signupSource="guest_sidebar"
        variant="sidebar-primary"
      />
      {isNewVisitor ? (
        <p className="text-pretty text-text-muted text-xs">
          {welcomeTrialCardTermsLine(trialLengthDays)}
        </p>
      ) : null}
    </div>
  );
};
