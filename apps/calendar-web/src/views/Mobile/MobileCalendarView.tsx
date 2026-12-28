import { Link } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import {
  readSessionResolved,
  subscribeSessionResolved,
} from "@web/auth/compass/session/auth-session.store";
import { useSession } from "@web/auth/compass/session/useSession";
import { ConnectProviderChooser } from "@web/auth/providers/ConnectProviderChooser";
import {
  selectUserMetadataStatus,
  useUserMetadataStore,
} from "@web/auth/state/user-metadata.store";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";
import { ROOT_ROUTES } from "@web/common/constants/routes";
import { useAuthModal } from "@web/components/AuthModal/hooks/useAuthModal";
import { useLogoutConfirmation } from "@web/components/LogoutConfirmation/hooks/useLogoutConfirmation";
import { useAppLockReason } from "@web/shortcuts/app-lock";
import { MobileDayEvents } from "@web/views/Mobile/MobileDayEvents";
import { MobileDesktopNote } from "@web/views/Mobile/MobileDesktopNote";

export const MOBILE_CALENDAR_SIGNED_OUT_TITLE = "See your day in Compass";

export const MOBILE_CALENDAR_SIGNED_OUT_BODY =
  "Sign up free and connect your calendar. Your events show up right here.";

export const MOBILE_CALENDAR_CONNECT_TITLE = "Bring your events";

export const MOBILE_CALENDAR_CONNECT_BODY =
  "Connect your calendar to see your day here.";

const PRIMARY_BUTTON_CLASS =
  "c-focus-ring min-h-11 w-full rounded bg-accent px-4 font-medium text-base text-on-accent hover:bg-accent-hover";

const QUIET_BUTTON_CLASS =
  "c-focus-ring min-h-11 rounded px-2 text-sm text-text-muted hover:text-text";

/**
 * Compass Calendar on a phone: a signed-out visitor can sign up and connect a
 * calendar, then sees their day and can step through days. Editing and the
 * week and month views stay on the computer, which the footer points to.
 */
export function MobileCalendarView() {
  const { authenticated } = useSession();
  const sessionResolved = useSyncExternalStore(
    subscribeSessionResolved,
    readSessionResolved,
  );
  const connectionCount = useUserMetadataStore(
    (state) => state.current?.connections?.length ?? 0,
  );
  const metadataStatus = useUserMetadataStore(selectUserMetadataStatus);
  const { openModal } = useAuthModal();
  const { openLogoutConfirmation } = useLogoutConfirmation();
  useAppLockReason("mobileCalendar", true);

  const needsConnection =
    authenticated && metadataStatus === "loaded" && connectionCount === 0;

  return (
    <main className="min-h-dvh bg-background px-4 py-6" data-document-scroll>
      <div className="mx-auto flex w-full max-w-md flex-col gap-6">
        <header className="flex items-center justify-between gap-3">
          <p className="font-retro text-2xl text-text leading-none">
            Compass Calendar
          </p>
          <div className="flex items-center gap-1">
            {IS_BOOKING_ENABLED && authenticated ? (
              <Link className={QUIET_BUTTON_CLASS} to={ROOT_ROUTES.MEETINGS}>
                <span className="flex min-h-11 items-center">Meetings</span>
              </Link>
            ) : null}
            {sessionResolved ? (
              <button
                className={QUIET_BUTTON_CLASS}
                onClick={() =>
                  authenticated ? openLogoutConfirmation() : openModal("login")
                }
                type="button"
              >
                {authenticated ? "Log out" : "Log in"}
              </button>
            ) : null}
          </div>
        </header>

        {sessionResolved && !authenticated ? (
          <section className="flex flex-col gap-4 rounded-md border border-border-strong bg-surface-panel p-4 shadow-retro">
            <h1 className="font-medium text-2xl text-text leading-tight">
              {MOBILE_CALENDAR_SIGNED_OUT_TITLE}
            </h1>
            <p className="text-sm text-text-muted">
              {MOBILE_CALENDAR_SIGNED_OUT_BODY}
            </p>
            <button
              className={PRIMARY_BUTTON_CLASS}
              onClick={() => openModal("signUp")}
              type="button"
            >
              Sign up free
            </button>
          </section>
        ) : null}

        {needsConnection ? (
          <section className="flex flex-col gap-4 rounded-md border border-border-strong bg-surface-panel p-4 shadow-retro">
            <h1 className="font-medium text-2xl text-text leading-tight">
              {MOBILE_CALENDAR_CONNECT_TITLE}
            </h1>
            <p className="text-sm text-text-muted">
              {MOBILE_CALENDAR_CONNECT_BODY}
            </p>
            <ConnectProviderChooser variant="prompt" />
          </section>
        ) : null}

        {authenticated && !needsConnection ? (
          <section className="rounded-md border border-border-strong bg-surface-panel p-4 shadow-retro">
            <MobileDayEvents />
          </section>
        ) : null}

        {sessionResolved ? null : (
          <p className="py-6 text-center text-sm text-text-muted">Loading…</p>
        )}

        <MobileDesktopNote />
      </div>
    </main>
  );
}
