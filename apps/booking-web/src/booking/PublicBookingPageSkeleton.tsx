import { PublicBookingLayout } from "@booking-web/booking/PublicBookingLayout";
import { PublicBookingMonthGridSkeleton } from "@booking-web/booking/PublicBookingMonthGridSkeleton";
import { PublicBookingSlotPaneSkeleton } from "@booking-web/booking/PublicBookingSlotPaneSkeleton";
import { formatBookingMonthHeading } from "@booking-web/booking/public-booking.format";

interface PublicBookingPageSkeletonProps {
  title: string;
  description: string;
  monthKey: string;
  timeZone: string;
}

/**
 * The host page's own shape while its details load, so a guest sees the page
 * fill in where it will stand instead of a line of text that swaps out.
 */
export function PublicBookingPageSkeleton({
  title,
  description,
  monthKey,
  timeZone,
}: PublicBookingPageSkeletonProps) {
  return (
    <PublicBookingLayout wide showFooter={false}>
      <section aria-busy="true" aria-labelledby="booking-loading-heading">
        <h1 id="booking-loading-heading" className="sr-only">
          {title}
        </h1>
        <p role="status" className="sr-only">
          {description}
        </p>
        <div className="flex flex-col gap-2" aria-hidden="true">
          <div className="h-7 w-56 rounded-sm bg-surface-panel motion-safe:animate-pulse" />
          <div className="h-4 w-32 rounded-sm bg-surface-panel motion-safe:animate-pulse" />
          <div className="h-4 w-44 rounded-sm bg-surface-panel motion-safe:animate-pulse" />
        </div>
        <div className="mt-6 grid w-full min-w-0 gap-6 sm:grid-cols-2">
          <PublicBookingMonthGridSkeleton
            monthHeading={formatBookingMonthHeading(monthKey, timeZone)}
          />
          <PublicBookingSlotPaneSkeleton />
        </div>
      </section>
    </PublicBookingLayout>
  );
}
