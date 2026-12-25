import { CalendarIcon } from "@phosphor-icons/react/dist/csr/Calendar";
import { Link, useSearch } from "@tanstack/react-router";
import { Suspense, useEffect, useMemo, useSyncExternalStore } from "react";
import {
  readSessionResolved,
  subscribeSessionResolved,
} from "@web/auth/compass/session/auth-session.store";
import { useSession } from "@web/auth/compass/session/useSession";
import { LazyBookingSettingsSection as BookingSettingsSection } from "@web/booking/BookingSettingsSection.lazy";
import {
  readGuestMeetingSetupDraft,
  setGuestMeetingSetupPaidIntent,
} from "@web/booking/guest-meeting-setup-draft.util";
import { MeetSettingsLoading } from "@web/booking/MeetSettingsLoading";
import { isMeetingSetupRequested } from "@web/booking/meeting-setup.search";
import { DEFAULT_CALENDAR_ROUTE } from "@web/common/constants/routes";
import { isMobileOS } from "@web/common/utils/device/device.util";
import {
  type AuthSearch,
  useAuthModal,
} from "@web/components/AuthModal/hooks/useAuthModal";
import { useLogoutConfirmation } from "@web/components/LogoutConfirmation/hooks/useLogoutConfirmation";
import { ReferralInviteBoundary } from "@web/referral/ReferralInviteBoundary";
import {
  selectGuestMeetingSetupActive,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useAppLockReason } from "@web/shortcuts/app-lock";

export const MOBILE_MEET_GUEST_INTRO =
  "Set up your meeting page, then sign up to save and go live.";

export const MOBILE_MEET_CALENDAR_NUDGE =
  "Compass is also a calendar you drive from the keyboard. Open compasscalendar.com on a computer to plan your whole week.";

export const MEET_APP_CALENDAR_LINK_LABEL = "Open Compass Calendar";

export const MEET_APP_CALENDAR_NUDGE =
  "Your account also works in Compass Calendar, a fast calendar for planning your week. Same login, nothing to set up.";

export const MEET_APP_SIGNED_OUT = "Log in to see your meeting page.";

/** Same words as the landing and comparison page CTAs that lead here. */
export const MEET_APP_START_SETUP = "Get a free booking link";

export const MEET_APP_DOCUMENT_TITLE = "Compass Meetings";

const LOADING = <MeetSettingsLoading />;

/**
 * Compass Meetings as its own app: the Meeting settings page on its own, full
 * width, with no calendar around it. Signed-in hosts reach it at /meetings
 * (the /meet landing sends them here, as the homepage sends them to /week),
 * and a phone shows it in place of the calendar. A visitor from a /meet page
 * on a phone walks the guest setup wizard here and signs up at the end.
 */
export function MeetAppView() {
  const { authenticated } = useSession();
  const sessionResolved = useSyncExternalStore(
    subscribeSessionResolved,
    readSessionResolved,
  );
  const search = useSearch({ strict: false }) as AuthSearch;
  const guestMeetingSetupActive = useSettingsStore(
    selectGuestMeetingSetupActive,
  );
  const { openModal } = useAuthModal();
  const { openLogoutConfirmation } = useLogoutConfirmation();
  // The calendar is keyboard-first and does not run on a phone.
  const isMobile = useMemo(() => isMobileOS(), []);
  useAppLockReason("mobileMeet", true);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = MEET_APP_DOCUMENT_TITLE;
    return () => {
      document.title = previousTitle;
    };
  }, []);

  const showSettings = authenticated || guestMeetingSetupActive;
  // A setup link starts the guest wizard a moment after load; until then the
  // page is loading, not signed out.
  const showSignedOut =
    !showSettings && sessionResolved && !isMeetingSetupRequested(search);

  const canResumeSetup = showSignedOut && readGuestMeetingSetupDraft() != null;

  return (
    <main className="min-h-dvh bg-background px-4 py-6" data-document-scroll>
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 md:max-w-2xl">
        <header className="flex items-center justify-between gap-3">
          <p className="font-retro text-2xl text-text leading-none">
            Compass Meetings
          </p>
          <div className="flex items-center gap-1">
            {authenticated && !isMobile ? (
              <Link
                aria-label={MEET_APP_CALENDAR_LINK_LABEL}
                className="c-focus-ring flex min-h-11 items-center gap-2 rounded px-2 text-sm text-text-muted hover:text-text"
                title={MEET_APP_CALENDAR_LINK_LABEL}
                to={DEFAULT_CALENDAR_ROUTE}
              >
                <CalendarIcon aria-hidden="true" size={18} />
                <span>Calendar</span>
              </Link>
            ) : null}
            <button
              className="c-focus-ring min-h-11 rounded px-2 text-sm text-text-muted hover:text-text"
              onClick={() =>
                authenticated ? openLogoutConfirmation() : openModal("login")
              }
              type="button"
            >
              {authenticated ? "Log out" : "Log in"}
            </button>
          </div>
        </header>

        {/* The landing pages' window: an ink border with a hard shadow. */}
        <section className="flex flex-col gap-4 rounded-md border border-border-strong bg-surface-panel p-4 shadow-retro md:p-8">
          <h1 className="font-medium text-2xl text-text leading-tight">
            Your meeting page
          </h1>
          {showSettings ? (
            <>
              {authenticated ? null : (
                <p className="text-sm text-text-muted">
                  {MOBILE_MEET_GUEST_INTRO}
                </p>
              )}
              <Suspense fallback={LOADING}>
                {/* Remount on sign-up, as the desktop modal does, so the form
                    reseeds from the saved draft for the new account. */}
                <BookingSettingsSection
                  expandedShareActions
                  key={authenticated ? "host" : "guest"}
                />
              </Suspense>
            </>
          ) : showSignedOut ? (
            <>
              <p className="text-sm text-text-muted">
                {canResumeSetup
                  ? "Your meeting page draft is saved in this browser."
                  : MEET_APP_SIGNED_OUT}
              </p>
              {/* A visitor who reloads mid-setup, or opens /meetings from a
                  bookmark, can still start without an account. */}
              <div>
                <button
                  className="c-focus-ring min-h-11 rounded bg-accent px-4 font-medium text-on-accent text-sm hover:bg-accent-hover"
                  onClick={() => {
                    if (!canResumeSetup) setGuestMeetingSetupPaidIntent(false);
                    settingsActions.beginGuestMeetingSetup();
                  }}
                  type="button"
                >
                  {canResumeSetup
                    ? "Resume meeting setup"
                    : MEET_APP_START_SETUP}
                </button>
              </div>
            </>
          ) : (
            LOADING
          )}
        </section>

        {authenticated ? <ReferralInviteBoundary surface="meet" /> : null}

        {/* The computer footer says "your account", which a guest mid-setup
            does not have yet; they came for a booking link. */}
        {isMobile || authenticated || !guestMeetingSetupActive ? (
          <footer className="border-border border-t pt-4 text-sm text-text-muted">
            {isMobile ? (
              MOBILE_MEET_CALENDAR_NUDGE
            ) : (
              <p>
                {MEET_APP_CALENDAR_NUDGE}{" "}
                <Link
                  className="c-focus-ring rounded text-text underline"
                  to={DEFAULT_CALENDAR_ROUTE}
                >
                  {MEET_APP_CALENDAR_LINK_LABEL}
                </Link>
              </p>
            )}
          </footer>
        ) : null}
      </div>
    </main>
  );
}
