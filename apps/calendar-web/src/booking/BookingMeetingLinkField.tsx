import { ArrowSquareOut } from "@phosphor-icons/react/dist/csr/ArrowSquareOut";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Copy } from "@phosphor-icons/react/dist/csr/Copy";
import { type RefCallback } from "react";
import { toHttpOrHttpsHref } from "@core/util/safe-http-url";
import { BookingFieldLabel } from "@web/booking/BookingFieldLabel";
import { BookingSlugFieldMessages } from "@web/booking/BookingSlugFieldMessages";
import { bookingAddressPrefix } from "@web/booking/booking-address.util";
import { BOOKING_TEXT_INPUT_CLASS_NAME } from "@web/booking/booking-form.styles";
import { reportBookingLinkCopied } from "@web/booking/booking-link-copy";
import { bookingFieldAttrs } from "@web/booking/booking-sequence.fields";
import { useCopiedFlag } from "@web/booking/use-copied-flag";
import { useBookingSlugField } from "@web/booking/useBookingSlugField";

const ICON_SIZE = 18;

interface BookingMeetingLinkFieldProps {
  bookingUrl: string | null;
  forceInvalid?: boolean;
  inputRef?: RefCallback<HTMLInputElement | null>;
  onChange: (slug: string) => void;
  savedSlug: string | null;
  showOpen?: boolean;
  slug: string;
}

export function BookingMeetingLinkField({
  bookingUrl,
  forceInvalid = false,
  inputRef,
  onChange,
  savedSlug,
  showOpen = true,
  slug,
}: BookingMeetingLinkFieldProps) {
  const prefix = bookingAddressPrefix(bookingUrl);
  const meetingUrl = slug ? `${prefix}${slug}` : prefix;
  const publishedMeetingHref =
    showOpen && savedSlug && slug === savedSlug && bookingUrl
      ? toHttpOrHttpsHref(bookingUrl)
      : undefined;
  const field = useBookingSlugField({
    forceInvalid,
    idPrefix: "booking-meeting-link",
    savedSlug,
    slug,
  });

  const { copied, copy } = useCopiedFlag(meetingUrl, (didCopy) => {
    reportBookingLinkCopied(didCopy, "button");
  });

  const handleInputChange = (raw: string) => {
    let next = raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
    const meetSuffix = next.match(/\/meet\/([^/?#]*)$/);
    if (meetSuffix) {
      next = meetSuffix[1];
    }
    onChange(next.toLowerCase());
  };

  return (
    <div className="min-w-0">
      <BookingFieldLabel htmlFor="booking-meeting-link">
        Meeting link
      </BookingFieldLabel>
      <input
        {...bookingFieldAttrs("address")}
        aria-describedby={field.describedBy}
        aria-invalid={field.showError || undefined}
        aria-label="Meeting link"
        autoCapitalize="none"
        className={`${BOOKING_TEXT_INPUT_CLASS_NAME} w-full min-w-0`}
        id="booking-meeting-link"
        onBlur={field.markBlurred}
        onChange={(event) => handleInputChange(event.target.value)}
        ref={inputRef}
        spellCheck={false}
        value={meetingUrl}
      />
      <BookingSlugFieldMessages field={field} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          className={`c-button gap-2 ${publishedMeetingHref ? "c-button-primary" : "c-button-secondary"}`}
          onClick={copy}
          type="button"
        >
          {copied ? (
            <Check aria-hidden="true" size={ICON_SIZE} />
          ) : (
            <Copy aria-hidden="true" size={ICON_SIZE} />
          )}
          Copy meeting link
        </button>
        {publishedMeetingHref ? (
          <a
            className="c-button c-button-secondary gap-2"
            href={publishedMeetingHref}
            rel="noreferrer"
            target="_blank"
          >
            <ArrowSquareOut aria-hidden="true" size={ICON_SIZE} />
            Open meeting page
          </a>
        ) : null}
      </div>
      {publishedMeetingHref ? (
        <p className="mt-2 text-sm text-text-muted">
          Open your page as a guest and try booking with yourself before sharing
          your link.
        </p>
      ) : null}
    </div>
  );
}
