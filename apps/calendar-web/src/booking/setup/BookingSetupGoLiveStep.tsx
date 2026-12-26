import {
  type AdminPutBookingPageInput,
  type BookingDurationMinutes,
  type WeeklyAvailability,
} from "@core/types/booking.contracts";
import { type Calendar } from "@core/types/calendar.contracts";
import { type TimeZone } from "@core/types/domain-primitives";
import { formatBookingTimezoneLabel } from "@web/booking/BookingTimezoneField";
import { bookingAddressPrefix } from "@web/booking/booking-address.util";
import { formatBookingDestinationOptionLabel } from "@web/booking/booking-conference.copy";
import { isGuestMeetingSetupPaidIntent } from "@web/booking/guest-meeting-setup-draft.util";
import { summarizeAvailability } from "@web/booking/weekly-hours";

export const GUEST_DESTINATION_LABEL = "Your connected calendar, after sign-up";

interface BookingSetupGoLiveStepProps {
  bookingUrl: string | null;
  destinationCalendar: Calendar | undefined;
  durationMinutes: BookingDurationMinutes;
  calendlyIntent?: boolean;
  meetingTypes?: AdminPutBookingPageInput["meetingTypes"];
  /** Before sign-up the only calendar is the browser's local one, never the real destination. */
  guest?: boolean;
  slug: string;
  timeZone: TimeZone;
  weeklyAvailability: WeeklyAvailability;
}

export function BookingSetupGoLiveStep({
  bookingUrl,
  destinationCalendar,
  durationMinutes,
  calendlyIntent = false,
  meetingTypes,
  guest = false,
  slug,
  timeZone,
  weeklyAvailability,
}: BookingSetupGoLiveStepProps) {
  const prefix = bookingAddressPrefix(bookingUrl);
  const hoursSummary = summarizeAvailability(weeklyAvailability);
  const destinationLabel = guest
    ? GUEST_DESTINATION_LABEL
    : destinationCalendar
      ? formatBookingDestinationOptionLabel(destinationCalendar)
      : "No writable calendars";

  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm text-text">
        <dt className="text-text-muted">Link</dt>
        <dd className="break-all">
          {prefix}
          {slug}
        </dd>
        <dt className="text-text-muted">Hours</dt>
        <dd>{hoursSummary}</dd>
        <dt className="text-text-muted">Timezone</dt>
        <dd>{formatBookingTimezoneLabel(timeZone)}</dd>
        <dt className="text-text-muted">Duration</dt>
        <dd>
          {calendlyIntent && meetingTypes?.length ? (
            <ul className="space-y-1">
              {meetingTypes.map((type) => (
                <li key={type.id}>
                  {type.label}, {type.durationMinutes} min
                </li>
              ))}
            </ul>
          ) : (
            `${durationMinutes} minutes`
          )}
        </dd>
        <dt className="text-text-muted">Destination</dt>
        <dd>{destinationLabel}</dd>
      </dl>
      {calendlyIntent ? (
        <div className="mt-3 space-y-1 text-sm">
          <p className="font-medium">Before moving your clients</p>
          <p className="text-text-muted">
            Imported prices, per-type schedules and days off need review in
            Meeting settings. Keep your existing Calendly links until you test
            your new link. No past bookings are moved.
          </p>
          <a
            className="underline"
            href="/meet#booking-example"
            target="_blank"
            rel="noopener noreferrer"
          >
            Try a sample booking (no meeting or email sent)
          </a>
        </div>
      ) : null}
      {isGuestMeetingSetupPaidIntent() ? (
        <p className="mt-3 text-sm text-text-muted">
          Start with a free link. After publishing, connect Stripe and start
          your 30-day paid-booking trial if eligible.
        </p>
      ) : null}
    </>
  );
}
