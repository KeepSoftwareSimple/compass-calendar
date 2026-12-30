import { PublicBookingLayout } from "@booking-web/booking/PublicBookingLayout";
import { PublicBookingLoadingPirate } from "@booking-web/booking/PublicBookingLoadingPirate";
import { useBookingHeadingFocus } from "@booking-web/booking/use-booking-heading-focus";
import { type ReactNode } from "react";
import { BusyLabel } from "@web/components/InlineSpinner/BusyLabel";

// Headings take focus from code (on load and after each step) so screen
// readers announce them. Nobody can act on a heading, so it shows no ring:
// on a phone, Safari and Chrome drew a box around it on pages opened from a
// link, such as cancel and reschedule.
export const PUBLIC_BOOKING_HEADING_CLASS =
  "font-semibold text-text text-xl focus:outline-none";

interface PublicBookingStatusMessageProps {
  title: string;
  description: string;
  retryQuery?: { refetch: () => Promise<unknown>; isFetching: boolean };
  /** Still waiting on an answer: the pirate scouts so the page never looks stuck. */
  loading?: boolean;
  children?: ReactNode;
}

export function PublicBookingStatusMessage({
  title,
  description,
  retryQuery,
  loading = false,
  children,
}: PublicBookingStatusMessageProps) {
  const headingRef = useBookingHeadingFocus(title);

  return (
    <PublicBookingLayout>
      <section
        aria-busy={loading || undefined}
        aria-labelledby="booking-status-heading"
        className="c-welcome-step-in"
      >
        {loading ? (
          <div className="mb-4">
            <PublicBookingLoadingPirate />
          </div>
        ) : null}
        <h1
          ref={headingRef}
          id="booking-status-heading"
          tabIndex={-1}
          className={PUBLIC_BOOKING_HEADING_CLASS}
        >
          {title}
        </h1>
        <p className="mt-2 text-sm text-text-muted">{description}</p>
        {retryQuery && (
          <button
            type="button"
            className="c-focus-ring mt-1 inline-flex min-h-11 items-center rounded-xs text-sm text-text underline"
            disabled={retryQuery.isFetching}
            onClick={() => void retryQuery.refetch()}
          >
            <BusyLabel busy={retryQuery.isFetching}>
              {retryQuery.isFetching ? "Checking…" : "Try again"}
            </BusyLabel>
          </button>
        )}
        {children}
      </section>
    </PublicBookingLayout>
  );
}
