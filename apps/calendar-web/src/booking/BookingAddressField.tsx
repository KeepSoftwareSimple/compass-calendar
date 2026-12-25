import { type RefCallback } from "react";
import { BookingFieldLabel } from "@web/booking/BookingFieldLabel";
import { BookingSlugFieldMessages } from "@web/booking/BookingSlugFieldMessages";
import { bookingAddressPrefix } from "@web/booking/booking-address.util";
import { BOOKING_TEXT_INPUT_CLASS_NAME } from "@web/booking/booking-form.styles";
import { bookingFieldAttrs } from "@web/booking/booking-sequence.fields";
import { useBookingSlugField } from "@web/booking/useBookingSlugField";

interface BookingAddressFieldProps {
  bookingUrl: string | null;
  forceInvalid?: boolean;
  externalError?: string | null;
  checkWarning?: string | null;
  inputRef?: RefCallback<HTMLInputElement | null>;
  onChange: (slug: string) => void;
  slug: string;
}

/**
 * Bare slug input for the setup wizard, where the page has no saved address
 * yet. Hosts editing a live page get BookingMeetingLinkField instead.
 */
export function BookingAddressField({
  bookingUrl,
  forceInvalid = false,
  externalError,
  checkWarning,
  inputRef,
  onChange,
  slug,
}: BookingAddressFieldProps) {
  const prefix = bookingAddressPrefix(bookingUrl);
  const field = useBookingSlugField({
    forceInvalid,
    idPrefix: "booking-address",
    savedSlug: null,
    slug,
  });

  const describedBy =
    [
      field.describedBy,
      externalError ? "booking-address-server-error" : null,
      checkWarning ? "booking-address-check-warning" : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className="min-w-0">
      <BookingFieldLabel htmlFor="booking-address">
        Page address
      </BookingFieldLabel>
      <input
        {...bookingFieldAttrs("address")}
        aria-describedby={describedBy}
        aria-invalid={field.showError || Boolean(externalError) || undefined}
        autoCapitalize="none"
        className={`${BOOKING_TEXT_INPUT_CLASS_NAME} w-full min-w-0`}
        id="booking-address"
        onBlur={field.markBlurred}
        ref={inputRef}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        spellCheck={false}
        value={slug}
      />
      <p className="break-all text-text-muted text-xs">
        Your link: {prefix}
        {slug}
      </p>
      <BookingSlugFieldMessages field={field} />
      {externalError ? (
        <p
          id="booking-address-server-error"
          role="alert"
          className="mt-2 font-medium text-sm text-text"
        >
          {externalError}
        </p>
      ) : null}
      {checkWarning ? (
        <p
          id="booking-address-check-warning"
          role="status"
          className="mt-2 text-sm text-text-muted"
        >
          {checkWarning}
        </p>
      ) : null}
    </div>
  );
}
