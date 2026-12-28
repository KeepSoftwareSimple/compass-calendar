import { useState } from "react";
import { BookingApi } from "@web/api/booking.api";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";

const ONE_TIME_LINK_TOAST_ID = "booking-one-time-link";

const DEFAULT_CLASS_NAME = "c-button c-button-secondary self-start";

/**
 * Mints a fresh link that books once, even while the page is off, and copies
 * it. Each click makes a new link; earlier ones keep working until used.
 */
export function BookingOneTimeLinkButton({
  className = DEFAULT_CLASS_NAME,
}: {
  className?: string;
}) {
  const [isPending, setIsPending] = useState(false);

  const handleClick = async () => {
    setIsPending(true);
    try {
      const { url } = await BookingApi.createOneTimeLink();
      const didCopy = await copyText(url);
      showStatusToast(
        ONE_TIME_LINK_TOAST_ID,
        didCopy
          ? "One-time link copied. It works for one booking."
          : `Could not copy. Your one-time link: ${url}`,
      );
    } catch {
      showStatusToast(
        ONE_TIME_LINK_TOAST_ID,
        "Could not create a one-time link. Try again.",
      );
    } finally {
      setIsPending(false);
    }
  };

  return (
    <button
      className={className}
      disabled={isPending}
      onClick={() => void handleClick()}
      type="button"
    >
      Copy one-time link
    </button>
  );
}
