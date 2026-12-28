import { BOOKING_SECONDARY_BUTTON_CLASS_NAME } from "@web/booking/booking-form.styles";
import { bookingInlineEmbedHtml } from "@web/booking/booking-website-button.util";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";

const INLINE_EMBED_TOAST_ID = "booking-inline-embed";

/** Copies an iframe that shows the meeting page inline on the host's site. */
export function BookingInlineEmbedCopy({
  bookingUrl,
}: Readonly<{ bookingUrl: string }>) {
  const handleClick = async () => {
    const html = bookingInlineEmbedHtml(bookingUrl);
    const didCopy = await copyText(html);
    showStatusToast(
      INLINE_EMBED_TOAST_ID,
      didCopy
        ? "Inline embed copied. Paste it into your site's HTML or embed block to show your meeting page right on your site."
        : `Could not copy. Paste this into your site: ${html}`,
    );
  };

  return (
    <button
      className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
      onClick={() => void handleClick()}
      type="button"
    >
      Copy inline embed
    </button>
  );
}
