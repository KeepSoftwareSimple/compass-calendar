import { BOOKING_SECONDARY_BUTTON_CLASS_NAME } from "@web/booking/booking-form.styles";
import { bookingWebsiteButtonHtml } from "@web/booking/booking-website-button.util";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";

const WEBSITE_BUTTON_TOAST_ID = "booking-website-button";

/** Copies a "Book a time" button the host can paste into their website. */
export function BookingWebsiteButtonCopy({
  bookingUrl,
}: Readonly<{ bookingUrl: string }>) {
  const handleClick = async () => {
    const html = bookingWebsiteButtonHtml(bookingUrl);
    const didCopy = await copyText(html);
    showStatusToast(
      WEBSITE_BUTTON_TOAST_ID,
      didCopy
        ? "Website button copied. Paste it into your site's HTML or embed block."
        : `Could not copy. Paste this into your site: ${html}`,
    );
  };

  return (
    <button
      className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
      onClick={() => void handleClick()}
      type="button"
    >
      Copy website button
    </button>
  );
}
