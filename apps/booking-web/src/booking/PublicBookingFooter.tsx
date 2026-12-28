import { ROOT_ROUTES } from "@booking-web/common/constants/routes";
import { bookingExitLinkProps } from "@booking-web/common/embed/booking-frame";
import {
  type BookingFooterSurface,
  trackBookingFooterClicked,
} from "@booking-web/telemetry/guest-booking-funnel";
import { BOOKING_ATTRIBUTION_CAMPAIGN } from "@core/booking/booking-attribution";
import { PixelPirate } from "@web/components/WelcomeModal/PixelPirate";

const FOOTER_LINK_CLASS =
  "c-focus-ring inline-flex min-h-11 items-center rounded-md text-text underline";

/**
 * Tagged so guests who find Compass Meetings on a host's page show up as their
 * own channel. The /meet landing carries these params on to its setup links.
 */
export function bookingFooterHref(surface: BookingFooterSurface): string {
  const params = new URLSearchParams({
    utm_source: "compass_meet",
    utm_medium: "booking_page",
    utm_campaign: BOOKING_ATTRIBUTION_CAMPAIGN,
    utm_content: surface,
  });
  return `${ROOT_ROUTES.LANDING}?${params.toString()}`;
}

/**
 * Guests get one friendly line inviting them to make their own page, while
 * the owner viewing their page gets a way back to their calendar.
 * `/meet` and `/` are same-origin in every deploy, so no host config is needed.
 */
export function PublicBookingFooter({
  isOwner = false,
  framed = false,
  surface = "other",
}: {
  isOwner?: boolean;
  /** Embedded on a host's site: tighter spacing, links open a new tab. */
  framed?: boolean;
  /** Which guest page shows the line, for click tracking. */
  surface?: BookingFooterSurface;
}) {
  const exitLinkProps = bookingExitLinkProps(framed);
  return (
    <footer
      className={`mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 border-border border-t pt-4 text-sm text-text-muted ${
        framed ? "pb-4" : "pb-10"
      }`}
    >
      {isOwner ? (
        <a className={FOOTER_LINK_CLASS} href="/" {...exitLinkProps}>
          Back to your calendar
        </a>
      ) : (
        <>
          <PixelPirate className="size-5 shrink-0" decorative />
          <span>
            {surface === "confirmation"
              ? "Booked with Compass Meetings."
              : "Made with Compass Meetings."}
          </span>
          <a
            className={FOOTER_LINK_CLASS}
            href={bookingFooterHref(surface)}
            {...exitLinkProps}
            onClick={() => trackBookingFooterClicked(surface, framed)}
          >
            Make your own free booking page
          </a>
        </>
      )}
    </footer>
  );
}
