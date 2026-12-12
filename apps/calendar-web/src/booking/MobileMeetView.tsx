import { Suspense } from "react";
import { useSession } from "@web/auth/compass/session/useSession";
import { LazyBookingSettingsSection as BookingSettingsSection } from "@web/booking/BookingSettingsSection.lazy";
import { useAuthModal } from "@web/components/AuthModal/hooks/useAuthModal";
import { useLogoutConfirmation } from "@web/components/LogoutConfirmation/hooks/useLogoutConfirmation";
import {
  selectGuestMeetingSetupActive,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useAppLockReason } from "@web/shortcuts/app-lock";

export const MOBILE_MEET_GUEST_INTRO =
  "Set up your meeting page, then sign up to save and go live.";

export const MOBILE_MEET_CALENDAR_NUDGE =
  "Compass is also a calendar you drive from the keyboard. Open compasscalendar.com on a computer to plan your whole week.";

const LOADING = (
  <p className="text-sm text-text-muted">Loading meeting settings…</p>
);

/**
 * What a phone shows instead of the calendar for Meet: the Meeting settings
 * page on its own, full width. A visitor from a /meet page walks the guest
 * setup wizard and signs up at the end; a signed-in host sees their live
 * page, link and settings. Settings does not open as a modal on a phone
 * (SettingsModalHost), so this is the only copy of the form there.
 */
export function MobileMeetView() {
  const { authenticated } = useSession();
  const guestMeetingSetupActive = useSettingsStore(
    selectGuestMeetingSetupActive,
  );
  const { openModal } = useAuthModal();
  const { openLogoutConfirmation } = useLogoutConfirmation();
  useAppLockReason("mobileMeet", true);

  return (
    <main className="min-h-dvh bg-background px-4 py-6">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6">
        <header className="flex items-center justify-between gap-3">
          <p className="text-sm text-text-muted">Compass Calendar / Meetings</p>
          <button
            className="c-focus-ring min-h-11 rounded px-2 text-sm text-text-muted hover:text-text"
            onClick={() =>
              authenticated ? openLogoutConfirmation() : openModal("login")
            }
            type="button"
          >
            {authenticated ? "Log out" : "Log in"}
          </button>
        </header>

        <section className="flex flex-col gap-4">
          <h1 className="font-medium text-2xl text-text">Your meeting page</h1>
          {authenticated ? null : (
            <p className="text-sm text-text-muted">{MOBILE_MEET_GUEST_INTRO}</p>
          )}
          {authenticated || guestMeetingSetupActive ? (
            <Suspense fallback={LOADING}>
              {/* Remount on sign-up, as the desktop modal does, so the form
                  reseeds from the saved draft for the new account. */}
              <BookingSettingsSection key={authenticated ? "host" : "guest"} />
            </Suspense>
          ) : (
            LOADING
          )}
        </section>

        <footer className="border-border border-t pt-4 text-sm text-text-muted">
          {MOBILE_MEET_CALENDAR_NUDGE}
        </footer>
      </div>
    </main>
  );
}
