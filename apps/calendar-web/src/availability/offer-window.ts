import { MAX_OFFERED_WINDOWS } from "@core/booking/availability-message";
import { availabilityActions } from "@web/availability/availability.store";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";

const OFFER_TOAST_ID = "availability-offer";

/**
 * Offer a picked span from the grid. Says why when it can't be offered, so a
 * drag never silently does nothing.
 */
export const offerWindow = (start: Date, end: Date): boolean => {
  const result = availabilityActions.add({
    start: start.toISOString(),
    end: end.toISOString(),
  });
  if (result === "past") {
    showStatusToast(OFFER_TOAST_ID, "Pick a time that hasn't started yet.");
  } else if (result === "full") {
    showStatusToast(
      OFFER_TOAST_ID,
      `You can offer up to ${MAX_OFFERED_WINDOWS} times at once.`,
    );
  }
  return result === "added";
};
