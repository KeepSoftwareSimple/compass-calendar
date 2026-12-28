import {
  type PublicBookingGuestDetails,
  PublicBookingGuestForm,
  type PublicBookingGuestFormValues,
} from "@booking-web/booking/PublicBookingGuestForm";
import { PUBLIC_BOOKING_TEXT_LINK_CLASS } from "@booking-web/booking/PublicBookingLayout";
import { PublicBookingSlotSummary } from "@booking-web/booking/PublicBookingSlotSummary";
import { type Ref } from "react";
import { type BookingMeetingTypeQuestion } from "@core/types/booking.contracts";

interface PublicBookingDetailsStepProps {
  headingRef: Ref<HTMLHeadingElement>;
  meetingLabel?: string;
  canChangeMeeting: boolean;
  slotStart: string;
  durationMinutes: number;
  timeZone: string;
  guestQuestion: string | null;
  priceLabel?: string;
  cancellationPolicy?: string;
  questions?: readonly BookingMeetingTypeQuestion[];
  disabled: boolean;
  values: PublicBookingGuestDetails;
  onChange: (values: PublicBookingGuestDetails) => void;
  onSubmit: (values: PublicBookingGuestFormValues) => void;
  onChangeTime: () => void;
}

export function PublicBookingDetailsStep({
  headingRef,
  meetingLabel,
  canChangeMeeting,
  slotStart,
  durationMinutes,
  timeZone,
  guestQuestion,
  priceLabel,
  cancellationPolicy,
  questions,
  disabled,
  values,
  onChange,
  onSubmit,
  onChangeTime,
}: PublicBookingDetailsStepProps) {
  return (
    <div className="c-booking-fade-in flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2
          ref={headingRef}
          id="booking-form-heading"
          tabIndex={-1}
          className="font-medium text-base text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Your details
        </h2>
        <button
          type="button"
          disabled={disabled}
          onClick={onChangeTime}
          className={`${PUBLIC_BOOKING_TEXT_LINK_CLASS} shrink-0 disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {canChangeMeeting ? "Change meeting or time" : "Change time"}
        </button>
      </div>
      <PublicBookingSlotSummary
        slotStart={slotStart}
        meetingLabel={meetingLabel}
        durationMinutes={durationMinutes}
        timeZone={timeZone}
      />
      <PublicBookingGuestForm
        disabled={disabled}
        submitDisabled={false}
        showHeading={false}
        durationMinutes={durationMinutes}
        guestTimeZone={timeZone}
        priceLabel={priceLabel}
        cancellationPolicy={cancellationPolicy}
        guestQuestion={guestQuestion}
        questions={questions}
        values={values}
        onChange={onChange}
        onSubmit={onSubmit}
      />
    </div>
  );
}
