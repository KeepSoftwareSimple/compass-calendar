import { isSavedBookingPage } from "@core/types/booking.contracts";
import { useSession } from "@web/auth/compass/session/useSession";
import { useBookingPageQuery } from "@web/booking/booking.query";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";

/**
 * Whether a copy can end with a booking link: the host is signed in and has
 * saved a Meetings page address (the page itself may be off). `checking` is
 * true while that is still loading.
 */
export function useOfferedTimesLink(enabled: boolean): {
  canLink: boolean;
  checking: boolean;
} {
  const { authenticated } = useSession();
  const queryEnabled = enabled && authenticated && IS_BOOKING_ENABLED;
  const { data, isPending } = useBookingPageQuery(queryEnabled);
  return {
    canLink: queryEnabled && isSavedBookingPage(data),
    checking: queryEnabled && isPending,
  };
}
