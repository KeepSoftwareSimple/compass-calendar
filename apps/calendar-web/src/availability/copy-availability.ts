import {
  formatAvailabilityMessage,
  type OfferedWindow,
} from "@core/booking/availability-message";
import { BookingApi } from "@web/api/booking.api";
import { track } from "@web/auth/posthog/track";
import {
  availabilityActions,
  setCopying,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { copyTextFrom } from "@web/common/utils/clipboard/clipboard.util";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";
import {
  selectIsSidebarOpen,
  useViewStore,
  viewActions,
} from "@web/events/stores/view.store";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { getTimeTravelZone } from "@web/timezone/time-travel.store";

const AVAILABILITY_TOAST_ID = "availability-copied";

/** The message as it would paste right now. */
export const buildAvailabilityMessage = (
  bookingUrl: string | null = null,
  windows = useAvailabilityStore.getState().windows,
) =>
  formatAvailabilityMessage({
    windows,
    timeZone: getEffectiveTimeZone(),
    secondTimeZone: getTimeTravelZone(),
    bookingUrl,
  });

const pluralTimes = (count: number) =>
  count === 1 ? "1 time" : `${count} times`;

/** A one-time link that books only the picked times, or null when it can't be made. */
const mintOfferedTimesLink = async (
  windows: OfferedWindow[],
): Promise<string | null> => {
  try {
    const { url } = await BookingApi.createOneTimeLink({ windows });
    return url;
  } catch {
    return null;
  }
};

let copyInFlight: Promise<boolean> | null = null;

/**
 * Copy the picked times and leave picking. With `withLink`, the message ends
 * with a link that books one of them. The picks are kept when the copy fails
 * so nothing is lost.
 */
export const copyAvailability = async (
  options: { withLink?: boolean } = {},
): Promise<boolean> => {
  // A second press while the link is being made would make a second link.
  if (copyInFlight) return copyInFlight;
  copyInFlight = runCopy(options);
  setCopying(true);
  try {
    return await copyInFlight;
  } finally {
    copyInFlight = null;
    setCopying(false);
  }
};

const runCopy = async ({
  withLink = false,
}: {
  withLink?: boolean;
}): Promise<boolean> => {
  const { windows } = useAvailabilityStore.getState();
  if (windows.length === 0) {
    showStatusToast(
      AVAILABILITY_TOAST_ID,
      "Drag on the calendar to pick times first.",
    );
    return false;
  }
  // Start the clipboard write now, inside the press; the text follows once
  // the link is made.
  const link = withLink ? mintOfferedTimesLink(windows) : Promise.resolve(null);
  const didCopy = await copyTextFrom(
    link.then((url) => buildAvailabilityMessage(url, windows)),
  );
  const bookingUrl = await link;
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
        ? `Copied ${times}. Set up Meetings to add a booking link.`
        : `Copied ${times}. Paste it anywhere.`,
  );
  // Close the round unless they already left it while the link was made.
  if (useAvailabilityStore.getState().windows === windows) {
    availabilityActions.finish();
  }
  return true;
};

export const startPickingAvailability = (
  source: "shortcut" | "palette" | "sidebar",
) => {
  if (useAvailabilityStore.getState().isPicking) return;
  availabilityActions.start();
  if (!selectIsSidebarOpen(useViewStore.getState())) {
    viewActions.setSidebarOpen(true);
  }
  track("availability_picking_started", { source });
};

/** Mod+Z while picking: step back a pick, or bring back the last round's. */
export const undoAvailability = (): boolean =>
  availabilityActions.undo() || availabilityActions.restore();
