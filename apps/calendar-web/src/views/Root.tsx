import { useSearch } from "@tanstack/react-router";
import { Suspense, useMemo } from "react";
import { useSession } from "@web/auth/compass/session/useSession";
import { LazyMeetAppView } from "@web/booking/MeetAppView.lazy";
import { MeetSettingsLoading } from "@web/booking/MeetSettingsLoading";
import { isMeetingSetupRequested } from "@web/booking/meeting-setup.search";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";
import { isMobileOS } from "@web/common/utils/device/device.util";
import { AuthenticatedLayout } from "@web/components/AuthenticatedLayout/AuthenticatedLayout";
import { type AuthSearch } from "@web/components/AuthModal/hooks/useAuthModal";
import { GlobalShortcutsHost } from "@web/components/CompassProvider/CompassProvider";
import { DocumentTitle } from "@web/components/DocumentTitle/DocumentTitle";
import { MobileGate } from "@web/components/MobileGate/MobileGate";
import {
  selectGuestMeetingSetupActive,
  useSettingsStore,
} from "@web/settings/settings.store";
import SSEProvider from "@web/sse/provider/SSEProvider";

export const RootView = () => {
  // Gate on the device OS, not the window width: narrow desktop windows get
  // the responsive layout. Static per session, so no listener is needed.
  const isMobile = useMemo(() => isMobileOS(), []);
  const search = useSearch({ strict: false }) as AuthSearch;
  const { authenticated } = useSession();
  const guestMeetingSetupActive = useSettingsStore(
    selectGuestMeetingSetupActive,
  );

  if (isMobile) {
    // Meetings work on a phone; the keyboard calendar does not. Visitors who
    // tapped a Meet setup CTA, and anyone signed in, get the meeting page.
    // Everyone else gets the mobile gate.
    const showMeet =
      IS_BOOKING_ENABLED &&
      (authenticated ||
        guestMeetingSetupActive ||
        isMeetingSetupRequested(search));
    return showMeet ? (
      <Suspense fallback={<MeetSettingsLoading />}>
        <LazyMeetAppView />
      </Suspense>
    ) : (
      <MobileGate />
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
