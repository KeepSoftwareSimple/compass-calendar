import { trackBookingSetupCtaClicked } from "@booking-web/telemetry/guest-booking-funnel";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";

const FOOTER_LINK_CLASS =
  "c-focus-ring inline-flex min-h-11 items-center rounded-md text-text underline";

/**
 * One quiet line: guests learn the page is Compass and can set up their own,
 * while the owner viewing their page gets a way back to their calendar.
 * `/` is same-origin in every deploy, so no host config is needed.
 */
export function PublicBookingFooter({
  isOwner = false,
}: {
  isOwner?: boolean;
}) {
  return (
    <footer className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-1 border-border border-t pt-4 pb-10 text-sm text-text-muted">
      <p>
        <span className="font-medium text-text">Compass Calendar</span>, the
        keyboard calendar.
      </p>
      {isOwner ? (
        <a className={FOOTER_LINK_CLASS} href="/">
          Back to your calendar
        </a>
      ) : (
        <a
          className={FOOTER_LINK_CLASS}
          href={meetingSetupRootHref()}
          onClick={() => trackBookingSetupCtaClicked("footer")}
        >
          Set up your own meeting page
        </a>
      )}
    </footer>
  );
}
