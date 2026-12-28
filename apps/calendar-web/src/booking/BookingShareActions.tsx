import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import classNames from "classnames";
import { useId, useState } from "react";
import { toHttpOrHttpsHref } from "@core/util/safe-http-url";
import { BookingInlineEmbedCopy } from "@web/booking/BookingInlineEmbedCopy";
import { BookingOneTimeLinkButton } from "@web/booking/BookingOneTimeLinkButton";
import { BookingWebsiteButtonCopy } from "@web/booking/BookingWebsiteButtonCopy";
import { BOOKING_SECONDARY_BUTTON_CLASS_NAME } from "@web/booking/booking-form.styles";
import { reportBookingLinkCopied } from "@web/booking/booking-link-copy";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";

interface BookingShareActionsProps {
  /** The live page's URL; null while the page is off. */
  bookingUrl: string | null;
  /** True when the saved public page has passed its bookability check. */
  messageReady: boolean;
  showOneTimeLink: boolean;
}

/**
 * Ways to share the page beyond its link. The two website snippets sit
 * behind one toggle so the row stays a single line in the Settings dialog.
 */
export function BookingShareActions({
  bookingUrl,
  messageReady,
  showOneTimeLink,
}: Readonly<BookingShareActionsProps>) {
  const [websiteOpen, setWebsiteOpen] = useState(false);
  const panelId = useId();
  const messageUrl =
    bookingUrl && messageReady ? toHttpOrHttpsHref(bookingUrl) : undefined;

  const copyMessage = async (url: string) => {
    const didCopy = await copyText(
      `Here's my booking link if you'd like to pick a time that works for you: ${url}`,
    );
    reportBookingLinkCopied(didCopy, "message", {
      onCopy: "Booking message copied. Paste it into an email or text.",
      onFail: "Could not copy the message. Copy the meeting link instead.",
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {messageUrl ? (
          <button
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            onClick={() => void copyMessage(messageUrl)}
            type="button"
          >
            Copy booking message
          </button>
        ) : null}
        {bookingUrl ? (
          <button
            aria-controls={websiteOpen ? panelId : undefined}
            aria-expanded={websiteOpen}
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            onClick={() => setWebsiteOpen((open) => !open)}
            type="button"
          >
            Add to your website
            <CaretDownIcon
              aria-hidden="true"
              className={classNames(
                "transition-transform",
                websiteOpen && "rotate-180",
              )}
              size={14}
            />
          </button>
        ) : null}
        {showOneTimeLink ? <BookingOneTimeLinkButton /> : null}
      </div>
      {bookingUrl && websiteOpen ? (
        <div
          className="flex flex-col gap-4 rounded-md border border-border p-3"
          id={panelId}
        >
          <div className="flex flex-col gap-2">
            <BookingInlineEmbedCopy bookingUrl={bookingUrl} />
            <p className="text-sm text-text-muted">
              Shows your meeting page on your site. Guests book without leaving
              it.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <BookingWebsiteButtonCopy bookingUrl={bookingUrl} />
            <p className="text-sm text-text-muted">
              A Book a time button that opens your meeting page in a new tab.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
