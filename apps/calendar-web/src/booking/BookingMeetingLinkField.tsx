import { ArrowSquareOut } from "@phosphor-icons/react/dist/csr/ArrowSquareOut";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Copy } from "@phosphor-icons/react/dist/csr/Copy";
import { type RefCallback } from "react";
import { toHttpOrHttpsHref } from "@core/util/safe-http-url";
import { track } from "@web/auth/posthog/track";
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
  /** The standalone app can give the primary link more room than Settings. */
  expandedShareActions?: boolean;
  forceInvalid?: boolean;
  inputRef?: RefCallback<HTMLInputElement | null>;
  onChange: (slug: string) => void;
  savedSlug: string | null;
  showOpen?: boolean;
  shareReady?: boolean;
  slug: string;
}

export function BookingMeetingLinkField({
  bookingUrl,
  expandedShareActions = false,
  forceInvalid = false,
  inputRef,
  onChange,
  savedSlug,
  showOpen = true,
  shareReady = true,
  slug,
}: BookingMeetingLinkFieldProps) {
  const prefix = bookingAddressPrefix(bookingUrl);
  const meetingUrl = slug ? `${prefix}${slug}` : prefix;
  const publishedMeetingHref =
    showOpen && savedSlug && slug === savedSlug && bookingUrl
      ? toHttpOrHttpsHref(bookingUrl)
      : undefined;
  const canShare = publishedMeetingHref != null && shareReady;
  const actionClassName = expandedShareActions
    ? "c-button gap-2"
    : "c-button-compact h-8 gap-1 rounded-xs px-2 text-xs whitespace-nowrap";
  const actionIconSize = expandedShareActions ? ICON_SIZE : 14;
  const field = useBookingSlugField({
    forceInvalid,
    idPrefix: "booking-meeting-link",
    savedSlug,
    slug,
  });

  const { copied, copy } = useCopiedFlag(
    publishedMeetingHref ?? "",
    (didCopy) => {
      reportBookingLinkCopied(didCopy, "button");
    },
  );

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
      <div
        className={
          expandedShareActions
            ? "flex flex-col gap-2"
            : "flex items-center gap-1"
        }
      >
        <input
          {...bookingFieldAttrs("address")}
          aria-describedby={field.describedBy}
          aria-invalid={field.showError || undefined}
          aria-label="Meeting link"
          autoCapitalize="none"
          className={`${BOOKING_TEXT_INPUT_CLASS_NAME} min-w-0 ${expandedShareActions ? "w-full" : "flex-1"}`}
          id="booking-meeting-link"
          onBlur={field.markBlurred}
          onChange={(event) => handleInputChange(event.target.value)}
          ref={inputRef}
          spellCheck={false}
          value={meetingUrl}
        />
        <div
          className={
            expandedShareActions
              ? "flex flex-wrap gap-2"
              : "flex shrink-0 gap-1"
          }
        >
          <button
            className={`${actionClassName} ${canShare ? "c-button-primary" : "c-button-secondary"}`}
            disabled={!canShare}
            onClick={copy}
            type="button"
          >
            {copied ? (
              <Check aria-hidden="true" size={actionIconSize} />
            ) : (
              <Copy aria-hidden="true" size={actionIconSize} />
            )}
            Copy meeting link
          </button>
          {publishedMeetingHref ? (
            <a
              className={`${actionClassName} c-button-secondary`}
              href={publishedMeetingHref}
              onClick={() => track("booking_host_preview_opened")}
              rel="noreferrer"
              target="_blank"
            >
              <ArrowSquareOut aria-hidden="true" size={actionIconSize} />
              Open meeting page
            </a>
          ) : null}
        </div>
      </div>
      <BookingSlugFieldMessages field={field} />
      {showOpen && savedSlug !== slug ? (
        <p className="mt-2 text-sm text-text-muted">
          Save this address before sharing it.
        </p>
      ) : null}
      {expandedShareActions && publishedMeetingHref && shareReady ? (
        <p className="mt-2 text-sm text-text-muted">
          Open your page to check available times as a guest. A meeting is only
          created if you submit a booking. When ready, copy your link into an
          email or message.
        </p>
      ) : null}
    </div>
  );
}
