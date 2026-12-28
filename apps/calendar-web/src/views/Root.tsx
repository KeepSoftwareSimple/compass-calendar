import { useSearch } from "@tanstack/react-router";
import { Suspense, useMemo, useState } from "react";
import { useSession } from "@web/auth/compass/session/useSession";
import { readGuestMeetingSetupDraft } from "@web/booking/guest-meeting-setup-draft.util";
import { LazyMeetAppView } from "@web/booking/MeetAppView.lazy";
import { MeetSettingsLoading } from "@web/booking/MeetSettingsLoading";
import { isMeetingSetupRequested } from "@web/booking/meeting-setup.search";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";
import { isMobileOS } from "@web/common/utils/device/device.util";
import { AuthenticatedLayout } from "@web/components/AuthenticatedLayout/AuthenticatedLayout";
import { type AuthSearch } from "@web/components/AuthModal/hooks/useAuthModal";
import { GlobalShortcutsHost } from "@web/components/CompassProvider/CompassProvider";
import { DocumentTitle } from "@web/components/DocumentTitle/DocumentTitle";
import {
  selectGuestMeetingSetupActive,
  useSettingsStore,
} from "@web/settings/settings.store";
import SSEProvider from "@web/sse/provider/SSEProvider";
import { MobileCalendarView } from "@web/views/Mobile/MobileCalendarView";

export const RootView = () => {
  // Gate on the device OS, not the window width: narrow desktop windows get
  // the responsive layout. Static per session, so no listener is needed.
  const isMobile = useMemo(() => isMobileOS(), []);
  const search = useSearch({ strict: false }) as AuthSearch;
  const { authenticated } = useSession();
  const guestMeetingSetupActive = useSettingsStore(
    selectGuestMeetingSetupActive,
  );

  // Once a phone visitor is in the meeting page setup, keep them there: going
  // live clears the setup flag, and the page should not switch to the
  // calendar under them.
  const [stayInMeet, setStayInMeet] = useState(false);
  const wantsMeet =
    IS_BOOKING_ENABLED &&
    (guestMeetingSetupActive ||
      isMeetingSetupRequested(search) ||
      (authenticated && readGuestMeetingSetupDraft() != null));
  if (isMobile && wantsMeet && !stayInMeet) setStayInMeet(true);

  if (isMobile) {
    // A phone gets the meeting page while setting one up, and otherwise a
    // simple day view of the calendar. Hosts reach Meet at /meetings.
    return wantsMeet || stayInMeet ? (
      <Suspense fallback={<MeetSettingsLoading />}>
        <LazyMeetAppView />
      </Suspense>
    ) : (
      <SSEProvider>
        <MobileCalendarView />
      </SSEProvider>
    );
  }

  return (
    <SSEProvider>
      <GlobalShortcutsHost />
      <DocumentTitle />
      <AuthenticatedLayout />
    </SSEProvider>
  );
};
