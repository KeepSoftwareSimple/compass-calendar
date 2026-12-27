import { isSavedBookingPage } from "@core/types/booking.contracts";
import { useSession } from "@web/auth/compass/session/useSession";
import { useAppAccess } from "@web/billing/useAppAccess";
import {
  useBookingPageQuery,
  useBookingStatusQuery,
} from "@web/booking/booking.query";
import { isLiveBookingPage } from "@web/booking/booking.util";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";

/**
 * Whether a copy can end with a booking link: the host is signed in and has
 * saved a Meetings page address (the page itself may be off). `checking` is
 * true while that is still loading.
 */
export function useOfferedTimesLink(enabled: boolean): {
  canLink: boolean;
  checking: boolean;
  /** Published page with a confirmed booking blocker. */
  pageBlocked: boolean;
  /** The host's page address, for the preview. Null without a saved page. */
  pageUrl: string | null;
  /** Reusable public link, independent of one-time link entitlement. */
  publicPageUrl: string | null;
} {
  const { authenticated } = useSession();
  const queryEnabled = enabled && authenticated && IS_BOOKING_ENABLED;
  const { data, isPending } = useBookingPageQuery(queryEnabled);
  const saved = queryEnabled && isSavedBookingPage(data);
  const live = queryEnabled && isLiveBookingPage(data);
  const status = useBookingStatusQuery(live);
  // Match Meetings settings: an explicit blocker prevents sharing, while an
  // unavailable status check does not claim the link is broken.
  const pageBlocked = live && status.data?.bookable === false;
  const access = useAppAccess();
  const fullAccess = access.kind !== "server" || !access.isReadOnly;
  return {
    canLink: saved && fullAccess && !pageBlocked,
    pageBlocked,
    checking: queryEnabled && isPending,
    pageUrl: saved ? data.bookingUrl : null,
    publicPageUrl: live && !pageBlocked ? data.bookingUrl : null,
  };
}
