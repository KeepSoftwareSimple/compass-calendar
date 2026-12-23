import { formatAvailabilityMessage } from "@core/booking/availability-message";
import { BookingApi } from "@web/api/booking.api";
import { track } from "@web/auth/posthog/track";
import {
  availabilityActions,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { getTimeTravelZone } from "@web/timezone/time-travel.store";

const AVAILABILITY_TOAST_ID = "availability-copied";

/** The message as it would paste right now. */
export const buildAvailabilityMessage = (bookingUrl: string | null = null) =>
  formatAvailabilityMessage({
    windows: useAvailabilityStore.getState().windows,
    timeZone: getEffectiveTimeZone(),
    secondTimeZone: getTimeTravelZone(),
    bookingUrl,
  });

const pluralTimes = (count: number) =>
  count === 1 ? "1 time" : `${count} times`;

/** A one-time link that books only the picked times, or null when it can't be made. */
const mintOfferedTimesLink = async (): Promise<string | null> => {
  try {
    const { url } = await BookingApi.createOneTimeLink({
      windows: useAvailabilityStore.getState().windows,
    });
    return url;
  } catch {
    return null;
  }
};

/**
 * Copy the picked times and leave picking. With `withLink`, the message ends
 * with a link that books one of them. The picks are kept when the copy fails
 * so nothing is lost.
 */
export const copyAvailability = async ({
  withLink = false,
}: {
  withLink?: boolean;
} = {}): Promise<boolean> => {
  const { windows } = useAvailabilityStore.getState();
  if (windows.length === 0) {
    showStatusToast(
      AVAILABILITY_TOAST_ID,
      "Drag on the calendar to pick times first.",
    );
    return false;
  }
  const bookingUrl = withLink ? await mintOfferedTimesLink() : null;
  const message = buildAvailabilityMessage(bookingUrl);
  const didCopy = await copyText(message);
  if (!didCopy) {
    showStatusToast(
      AVAILABILITY_TOAST_ID,
      "Could not copy. Select the message to copy it.",
    );
    return false;
  }
  track("availability_copied", {
    windows: windows.length,
    with_link: bookingUrl !== null,
  });
  const times = pluralTimes(windows.length);
  showStatusToast(
    AVAILABILITY_TOAST_ID,
    bookingUrl
      ? `Copied ${times}. The link books one of them.`
      : withLink
        ? `Copied ${times}. The booking link couldn't be made, so the message has none.`
        : `Copied ${times}. Paste it anywhere.`,
  );
  availabilityActions.finish();
  return true;
};

export const startPickingAvailability = (source: "shortcut" | "palette") => {
  if (useAvailabilityStore.getState().isPicking) return;
  availabilityActions.start();
  track("availability_picking_started", { source });
};
