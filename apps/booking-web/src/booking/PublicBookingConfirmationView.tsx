import { guestNotesLabel } from "@booking-web/booking/guest-question";
import {
  PUBLIC_BOOKING_TEXT_LINK_CLASS,
  PublicBookingLayout,
} from "@booking-web/booking/PublicBookingLayout";
import { PublicBookingNextStep } from "@booking-web/booking/PublicBookingNextStep";
import { PublicBookingSlotSummary } from "@booking-web/booking/PublicBookingSlotSummary";
import { PUBLIC_BOOKING_HEADING_CLASS } from "@booking-web/booking/PublicBookingStatusMessage";
import { useBookingHeadingFocus } from "@booking-web/booking/use-booking-heading-focus";
import { bookingExitLinkProps } from "@booking-web/common/embed/booking-frame";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { type BookingConference } from "@core/types/booking.contracts";
import { type BookingBranding } from "@core/types/booking-branding.contracts";
import {
  BOOKING_CONFERENCE_INVITE_COPY,
  resolveBookingConference,
} from "@web/booking/booking-conference.copy";
import { PixelPirate } from "@web/components/WelcomeModal/PixelPirate";

interface PublicBookingConfirmationViewProps {
  hostDisplayName: string;
  guestName: string;
  notes: string | null;
  guestQuestion?: string | null;
  meetingLocation?: string | null;
  afterBookingUrl?: string | null;
  meetLink?: string | null;
  durationMinutes: number;
  slotStart: string;
  timeZone: string;
  conference?: BookingConference;
  createsGoogleMeet?: boolean;
  cancelUrl?: string;
  rescheduleUrl?: string;
  onEditDetails?: () => void;
  branding?: BookingBranding | null;
  showAttribution?: boolean;
}

export function PublicBookingConfirmationView({
  hostDisplayName,
  guestName,
  notes,
  guestQuestion,
  meetingLocation,
  afterBookingUrl,
  meetLink,
  durationMinutes,
  slotStart,
  timeZone,
  conference,
  createsGoogleMeet = true,
  cancelUrl,
  rescheduleUrl,
  onEditDetails,
  branding = null,
  showAttribution = true,
}: PublicBookingConfirmationViewProps) {
  const headingRef = useBookingHeadingFocus(hostDisplayName);

  return (
    <PublicBookingLayout
      branding={branding}
      showAttribution={showAttribution}
      footerSurface="confirmation"
    >
      <section
        aria-labelledby="booking-confirmation-heading"
        className="c-welcome-step-in flex flex-col gap-4"
      >
        <div className="flex items-start gap-3">
          <CheckCircleIcon
            aria-hidden
            className="mt-0.5 shrink-0 text-success"
            size={28}
            weight="fill"
          />
          <h1
            ref={headingRef}
            id="booking-confirmation-heading"
            tabIndex={-1}
            className={PUBLIC_BOOKING_HEADING_CLASS}
          >
            You're meeting with {hostDisplayName}
          </h1>
          {/* One small cheer for a booking that went through. */}
          <PixelPirate
            className="c-pirate-cheer ml-auto size-10 shrink-0"
            decorative
          />
        </div>
        <PublicBookingSlotSummary
          durationMinutes={durationMinutes}
          slotStart={slotStart}
          timeZone={timeZone}
        />
        <dl className="rounded-md border border-border bg-surface-panel px-3 py-2 text-sm text-text">
          {meetingLocation ? (
            <div className="mb-2">
              <dt className="text-text-muted">Where</dt>
              <dd>{meetingLocation}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-text-muted">Name</dt>
            <dd>{guestName}</dd>
          </div>
          {notes ? (
            <div className="mt-2">
              <dt className="text-text-muted">
                {guestNotesLabel(guestQuestion)}
              </dt>
              <dd>{notes}</dd>
            </div>
          ) : null}
        </dl>
        {afterBookingUrl ? (
          <PublicBookingNextStep
            hostDisplayName={hostDisplayName}
            url={afterBookingUrl}
          />
        ) : null}
        <p className="text-sm text-text">
          {
            BOOKING_CONFERENCE_INVITE_COPY[
              resolveBookingConference(conference, createsGoogleMeet)
            ]
          }
        </p>
        {meetLink || onEditDetails ? (
          // One row of equal-width buttons on wider screens, stacked full
          // width on phones, so primary and secondary always line up.
          <div className="flex flex-col gap-2 sm:flex-row">
            {meetLink ? (
              <a
                href={meetLink}
                target="_blank"
                rel="noreferrer"
                className="c-button c-button-primary justify-center sm:flex-1"
              >
                Join meeting
              </a>
            ) : null}
            {onEditDetails ? (
              <button
                type="button"
                onClick={onEditDetails}
                className="c-button c-button-secondary justify-center sm:flex-1"
              >
                Edit details
              </button>
            ) : null}
          </div>
        ) : null}
        {cancelUrl || rescheduleUrl ? (
          // biome-ignore lint/a11y/useSemanticElements: fieldset's min-inline-size breaks the flex column; role="group" is the accessible equivalent
          <div
            className="flex flex-wrap justify-center gap-x-6"
            role="group"
            aria-label="Meeting actions"
          >
            {cancelUrl ? (
              <a
                href={cancelUrl}
                className={PUBLIC_BOOKING_TEXT_LINK_CLASS}
                {...bookingExitLinkProps()}
              >
                Cancel this meeting
              </a>
            ) : null}
            {rescheduleUrl ? (
              <a
                href={rescheduleUrl}
                className={PUBLIC_BOOKING_TEXT_LINK_CLASS}
                {...bookingExitLinkProps()}
              >
                Reschedule this meeting
              </a>
            ) : null}
          </div>
        ) : null}
      </section>
    </PublicBookingLayout>
  );
}
