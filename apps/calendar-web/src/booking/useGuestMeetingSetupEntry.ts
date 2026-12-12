import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useSession } from "@web/auth/compass/session/useSession";
import {
  isMeetingSetupRequested,
  MEETING_SETUP_SEARCH_PARAM,
} from "@web/booking/meeting-setup.search";
import { type AuthSearch } from "@web/components/AuthModal/hooks/useAuthModal";
import { settingsActions } from "@web/settings/settings.store";

/**
 * Opens Meeting settings when a guest follows the public-page footer CTA
 * (`/?meetingSetup=1`). Anonymous users preview the setup wizard locally;
 * saves are gated behind sign-up inside BookingSettingsSection. On a phone
 * the same wizard renders inline in MobileMeetView.
 */
export function useGuestMeetingSetupEntry() {
  const search = useSearch({ strict: false }) as AuthSearch;
  const navigate = useNavigate();
  const { authenticated } = useSession();
  const consumedRef = useRef(false);

  useEffect(() => {
    if (consumedRef.current || !isMeetingSetupRequested(search)) return;
    consumedRef.current = true;
    if (authenticated) {
      settingsActions.openSettings("booking");
    } else {
      settingsActions.beginGuestMeetingSetup();
    }
    void navigate({
      to: ".",
      replace: true,
      search: (prev: AuthSearch) => {
        const next = { ...prev };
        delete next[MEETING_SETUP_SEARCH_PARAM];
        return next;
      },
    });
  }, [authenticated, navigate, search]);
}
