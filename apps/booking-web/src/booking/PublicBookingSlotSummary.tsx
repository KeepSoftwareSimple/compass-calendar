import {
  formatBookingSlotLabel,
  formatDurationMinutes,
  formatGuestTimeZoneLabel,
} from "@booking-web/booking/public-booking.format";

interface PublicBookingSlotSummaryProps {
  slotStart: string;
  meetingLabel?: string;
  durationMinutes: number;
  timeZone: string;
}

export function PublicBookingSlotSummary({
  slotStart,
  meetingLabel,
  durationMinutes,
  timeZone,
}: PublicBookingSlotSummaryProps) {
  return (
    <dl className="rounded-md border border-border bg-surface-panel px-3 py-2 text-sm text-text">
      {meetingLabel ? (
        <div className="mb-2">
          <dt className="text-text-muted">Meeting</dt>
          <dd className="break-words font-medium">{meetingLabel}</dd>
        </div>
      ) : null}
      <div>
        <dt className="text-text-muted">When</dt>
        <dd>{formatBookingSlotLabel(slotStart, timeZone)}</dd>
      </div>
      <div className="mt-2">
        <dt className="text-text-muted">Duration</dt>
        <dd>{formatDurationMinutes(durationMinutes)}</dd>
      </div>
      <div className="mt-2">
        <dt className="text-text-muted">Timezone</dt>
        <dd>{formatGuestTimeZoneLabel(timeZone)}</dd>
      </div>
    </dl>
  );
}
