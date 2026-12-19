import { bookingExitLinkProps } from "@booking-web/common/embed/booking-frame";
import { trackBookingSetupCtaClicked } from "@booking-web/telemetry/guest-booking-funnel";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";

const FOOTER_LINK_CLASS =
  "c-focus-ring inline-flex min-h-11 items-center rounded-md text-text underline";

/**
 * One quiet link: guests can set up their own meeting page, while the owner
 * viewing their page gets a way back to their calendar.
 * `/` is same-origin in every deploy, so no host config is needed.
 */
export function PublicBookingFooter({
  isOwner = false,
  framed = false,
}: {
  isOwner?: boolean;
  /** Embedded on a host's site: tighter spacing, links open a new tab. */
  framed?: boolean;
}) {
  const exitLinkProps = bookingExitLinkProps(framed);
  return (
    <footer
      className={`mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-1 border-border border-t pt-4 text-sm text-text-muted ${
        framed ? "pb-4" : "pb-10"
      }`}
    >
      {isOwner ? (
        <a className={FOOTER_LINK_CLASS} href="/" {...exitLinkProps}>
          Back to your calendar
        </a>
      ) : (
        <a
          className={FOOTER_LINK_CLASS}
          href={meetingSetupRootHref()}
          {...exitLinkProps}
          onClick={() => trackBookingSetupCtaClicked("footer")}
        >
          Set up your own meeting page
        </a>
      )}
    </footer>
  );
}
