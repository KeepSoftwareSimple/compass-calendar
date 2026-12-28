import { createElement } from "react";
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
import { getToast } from "@web/common/utils/toast/toast.port";
import {
  selectIsSidebarOpen,
  useViewStore,
  viewActions,
} from "@web/events/stores/view.store";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { getTimeTravelZone } from "@web/timezone/time-travel.store";

const AVAILABILITY_TOAST_ID = "availability-status";
/** Its own id, so "is it still showing" means a copy just happened. */
export const AVAILABILITY_COPIED_TOAST_ID = "availability-copied";

/** The zone the shared times are shown in: the one picked, else the calendar's. */
export const getShareTimeZone = (): string =>
  useAvailabilityStore.getState().shareTimeZone ?? getEffectiveTimeZone();

/** The message as it would paste right now. */
export const buildAvailabilityMessage = (
  bookingUrl: string | null = null,
  windows = useAvailabilityStore.getState().windows,
  timeZone = getShareTimeZone(),
) =>
  formatAvailabilityMessage({
    windows,
    timeZone,
    secondTimeZone: getTimeTravelZone(),
    bookingUrl,
  });

/** Opens the guest's page in the same zone as the message (`?tz=`). */
export const withGuestTimeZone = (url: string, timeZone: string): string => {
  try {
    const link = new URL(url);
    link.searchParams.set("tz", timeZone);
    return link.toString();
  } catch {
    return url;
  }
};

/** A one-time link that books only the picked times, or null when it can't be made. */
const mintOfferedTimesLink = async (
  windows: OfferedWindow[],
  timeZone: string,
): Promise<string | null> => {
  try {
    const { url } = await BookingApi.createOneTimeLink({ windows });
    return withGuestTimeZone(url, timeZone);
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
  const timeZone = getShareTimeZone();
  if (windows.length === 0) {
    showStatusToast(
      AVAILABILITY_TOAST_ID,
      "Drag on the calendar to pick times first.",
    );
    return false;
  }
  // Start the clipboard write now, inside the press; the text follows once
  // the link is made.
  const link = withLink
    ? mintOfferedTimesLink(windows, timeZone)
    : Promise.resolve(null);
  const didCopy = await copyTextFrom(
    link.then((url) => buildAvailabilityMessage(url, windows, timeZone)),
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
    other_time_zone: timeZone !== getEffectiveTimeZone(),
  });
  getToast().dismiss(AVAILABILITY_TOAST_ID);
  const { CopiedAvailabilityToast } = await import(
    "@web/availability/CopiedAvailabilityToast"
  );
  showStatusToast(
    AVAILABILITY_COPIED_TOAST_ID,
    createElement(CopiedAvailabilityToast),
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
  // While the copied toast shows, its shortcut reopens the times just copied.
  const reopen = getToast().isActive(AVAILABILITY_COPIED_TOAST_ID);
  availabilityActions.start();
  if (reopen) {
    availabilityActions.restore();
    getToast().dismiss(AVAILABILITY_COPIED_TOAST_ID);
  }
  if (!selectIsSidebarOpen(useViewStore.getState())) {
    viewActions.setSidebarOpen(true);
  }
  track("availability_picking_started", { source, reopened: reopen });
};

/** Mod+Z while picking: step back a pick, or bring back the last round's. */
export const undoAvailability = (): boolean =>
  availabilityActions.undo() || availabilityActions.restore();
