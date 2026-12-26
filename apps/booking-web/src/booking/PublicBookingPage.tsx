import { MeetCheckoutReturn } from "@booking-web/booking/MeetCheckoutReturn";
import {
  formatMeetPrice,
  MEET_PAYMENT_CANCEL_HASH,
  MEET_PAYMENT_RETURN_HASH,
} from "@booking-web/booking/meet-checkout.util";
import { PublicBookingAlert } from "@booking-web/booking/PublicBookingAlert";
import { PublicBookingDetailsStep } from "@booking-web/booking/PublicBookingDetailsStep";
import { PublicBookingGuestForm } from "@booking-web/booking/PublicBookingGuestForm";
import { PublicBookingLayout } from "@booking-web/booking/PublicBookingLayout";
import { PublicBookingMeetingDetails } from "@booking-web/booking/PublicBookingMeetingDetails";
import { PublicBookingMeetingTypePicker } from "@booking-web/booking/PublicBookingMeetingTypePicker";
import { PublicBookingOwnerInbox } from "@booking-web/booking/PublicBookingOwnerInbox";
import { PublicBookingPageOwnerEditButton } from "@booking-web/booking/PublicBookingPageOwnerEditButton";
import { PublicBookingPageSkeleton } from "@booking-web/booking/PublicBookingPageSkeleton";
import { PublicBookingPicker } from "@booking-web/booking/PublicBookingPicker";
import { PublicBookingReportProblemLink } from "@booking-web/booking/PublicBookingReportProblemLink";
import { PublicBookingSkipLink } from "@booking-web/booking/PublicBookingSkipLink";
import {
  PUBLIC_BOOKING_HEADING_CLASS,
  PublicBookingStatusMessage,
} from "@booking-web/booking/PublicBookingStatusMessage";
import { PublicBookingTimezoneControl } from "@booking-web/booking/PublicBookingTimezoneControl";
import { formatDurationMinutes } from "@booking-web/booking/public-booking.format";
import { resolvePublicBookingPageView } from "@booking-web/booking/public-booking.view";
import { useBookingDocumentTitle } from "@booking-web/booking/use-booking-document-title";
import {
  isPublicBookingPageHeadingFocusPending,
  releasePublicBookingPageHeadingFocus,
  useBookingHeadingFocus,
} from "@booking-web/booking/use-booking-heading-focus";
import { usePublicBookingFlow } from "@booking-web/booking/use-public-booking-flow";
import { ROOT_ROUTES } from "@booking-web/common/constants/routes";
import {
  bookingExitLinkProps,
  isBookingPageFramed,
} from "@booking-web/common/embed/booking-frame";
import { MeetLandingLink } from "@booking-web/landing/MeetLandingLink";
import { Link, useParams } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { defaultMeetingTypeLabel } from "@core/types/booking.contracts";
import { track } from "@web/auth/posthog/track";
import {
  bookingConferenceLabel,
  resolveBookingConference,
} from "@web/booking/booking-conference.copy";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";

const BOOKING_PAGE_NOT_FOUND = {
  title: "Meeting page not found",
  description:
    "This link may be incorrect or the host stopped taking meetings.",
} as const;

export function PublicBookingPage() {
  const [paymentReturn, setPaymentReturn] = useState(() => {
    if (typeof window === "undefined") return undefined;
    const hash = window.location.hash;
    return hash === MEET_PAYMENT_CANCEL_HASH
      ? "cancel"
      : hash === MEET_PAYMENT_RETURN_HASH
        ? "return"
        : undefined;
  });
  if (paymentReturn) {
    return (
      <MeetCheckoutReturn
        cancelledAtStripe={paymentReturn === "cancel"}
        onBack={() => {
          window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname + window.location.search,
          );
          setPaymentReturn(undefined);
        }}
      />
    );
  }
  return <PublicBookingPageContent />;
}

function PublicBookingPageContent() {
  const { username } = useParams({ from: ROOT_ROUTES.BOOK });
  const flow = usePublicBookingFlow();
  const { pageQuery, slotsQuery } = flow;
  const focusHostHeadingRef = useRef(isPublicBookingPageHeadingFocusPending());
  const viewedSlugRef = useRef<string | null>(null);
  const pageReady = pageQuery.isSuccess && Boolean(pageQuery.data?.enabled);
  const headingRef = useBookingHeadingFocus(
    focusHostHeadingRef.current && pageReady ? username : null,
  );

  useEffect(() => {
    if (!pageQuery.isSuccess || !pageQuery.data?.enabled) return;
    if (viewedSlugRef.current === username) return;
    viewedSlugRef.current = username;
    track("booking_page_viewed", {
      duration_minutes: pageQuery.data.durationMinutes,
      embedded: isBookingPageFramed(),
    });
  }, [pageQuery.data, pageQuery.isSuccess, username]);

  useEffect(() => {
    if (!focusHostHeadingRef.current || pageQuery.isPending) {
      return;
    }
    const timer = window.setTimeout(() => {
      releasePublicBookingPageHeadingFocus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pageQuery.isPending]);

  useBookingDocumentTitle(
    pageQuery.data?.enabled
      ? `Meet with ${pageQuery.data.hostDisplayName}`
      : null,
  );

  const pageView = resolvePublicBookingPageView(
    pageQuery,
    slotsQuery.data,
    BOOKING_PAGE_NOT_FOUND,
  );

  if (
    pageQuery.data?.paidBookingsPaused &&
    flow.meetingType?.selected.paymentPrice
  ) {
    const alternatives = flow.meetingType.listed;
    return (
      <PublicBookingStatusMessage
        title="This meeting is not taking bookings right now"
        description="Contact the host directly for this meeting."
        retryQuery={pageQuery}
      >
        {alternatives.length > 0 ? (
          <Link
            className="c-focus-ring rounded-xs underline"
            to={ROOT_ROUTES.BOOK}
            params={{ username }}
            search={{ ...flow.genericSearch, type: alternatives[0]?.id }}
          >
            See available meeting types
          </Link>
        ) : null}
      </PublicBookingStatusMessage>
    );
  }

  if (flow.unavailableType) {
    return (
      <PublicBookingStatusMessage
        title="Meeting type unavailable"
        description="The host no longer offers this meeting type."
      >
        <Link
          className="c-focus-ring rounded-xs underline"
          to={ROOT_ROUTES.BOOK}
          params={{ username }}
          search={flow.genericSearch}
        >
          See other meeting types
        </Link>
      </PublicBookingStatusMessage>
    );
  }

  if (pageView.kind === "status" && pageView.loading) {
    return (
      <PublicBookingPageSkeleton
        title={pageView.title}
        description={pageView.description}
        monthKey={flow.monthKey}
        timeZone={flow.guestTimeZone}
      />
    );
  }

  if (pageView.kind === "status") {
    return (
      <PublicBookingStatusMessage
        title={pageView.title}
        description={pageView.description}
        retryQuery={
          pageView.retry &&
          { page: pageQuery, slots: slotsQuery }[pageView.retry]
        }
      >
        {pageView.retry === "page" ? (
          <PublicBookingReportProblemLink lead="Still not working?" />
        ) : null}
        {pageView.retry === "slots" && !flow.isPageOwner ? (
          <PublicBookingReportProblemLink lead="Need a time sooner? Contact the host directly, or let Compass know." />
        ) : null}
        {pageView.retry === "slots" && flow.isPageOwner && (
          <p className="mt-3 text-sm text-text">
            <a
              href={meetingSetupRootHref()}
              className="c-focus-ring rounded-xs underline"
              {...bookingExitLinkProps()}
            >
              Review your meeting page settings
            </a>{" "}
            to see what’s blocking bookings.
          </p>
        )}
        {pageView.notFound ? <MeetLandingLink /> : null}
      </PublicBookingStatusMessage>
    );
  }

  const { page } = pageView;
  const durationMinutes =
    flow.meetingType?.selected.durationMinutes ?? page.durationMinutes;

  const selectedType = flow.meetingType?.selected;
  const canChangeMeeting = (flow.meetingType?.listed.length ?? 0) > 1;
  const meetingLabel =
    selectedType &&
    (canChangeMeeting ||
      selectedType.label !==
        defaultMeetingTypeLabel(selectedType.durationMinutes))
      ? selectedType.label
      : undefined;
  const paymentPrice = selectedType?.paymentPrice;
  const priceLabel = paymentPrice ? formatMeetPrice(paymentPrice) : undefined;
  const summaryPrice =
    priceLabel ??
    (flow.meetingType?.listed.some((type) => type.paymentPrice)
      ? "Free"
      : undefined);
  const cancellationPolicy = flow.meetingType?.selected.cancellationPolicy;
  const submitting = flow.createReservation.isPending || flow.startingCheckout;
  return (
    <PublicBookingLayout
      wide
      isOwner={flow.isPageOwner === true}
      branding={page.branding}
      showAttribution={page.showAttribution}
      footerSurface="booking"
    >
      <PublicBookingSkipLink
        href={
          flow.showDetailsStep
            ? "#booking-form-heading"
            : "#booking-slots-heading"
        }
        label={
          flow.showDetailsStep ? "Skip to your details" : "Skip to open times"
        }
      />
      <header className="c-booking-fade-in flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1
            className={PUBLIC_BOOKING_HEADING_CLASS}
            ref={headingRef}
            tabIndex={-1}
          >
            Meet with {page.hostDisplayName}
          </h1>
          {flow.isPageOwner === true ? (
            <PublicBookingPageOwnerEditButton enabled={!flow.showDetailsStep} />
          ) : null}
        </div>
        <PublicBookingMeetingDetails
          durationLabel={formatDurationMinutes(durationMinutes)}
          priceLabel={summaryPrice}
          conferenceLabel={bookingConferenceLabel(
            resolveBookingConference(page.conference, page.createsGoogleMeet),
          )}
          location={page.meetingLocation}
        />
        {page.offeredTimes ? (
          <p className="text-sm text-text">
            Pick one of the times {page.hostDisplayName} offered.
          </p>
        ) : null}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-text-muted">
          <p>Times shown in your timezone</p>
          <PublicBookingTimezoneControl
            timeZone={flow.guestTimeZone}
            onChange={flow.handleTimeZoneChange}
          />
        </div>
      </header>

      {flow.alertMessage ? (
        <PublicBookingAlert
          message={flow.alertMessage}
          alertRef={flow.alertRef}
        />
      ) : null}

      {flow.showDetailsStep && flow.selectedSlotStart ? (
        <PublicBookingDetailsStep
          headingRef={flow.detailsHeadingRef}
          meetingLabel={meetingLabel}
          canChangeMeeting={canChangeMeeting}
          slotStart={flow.selectedSlotStart}
          durationMinutes={durationMinutes}
          timeZone={flow.guestTimeZone}
          priceLabel={priceLabel}
          cancellationPolicy={cancellationPolicy}
          guestQuestion={pageQuery.data?.guestQuestion ?? null}
          questions={flow.meetingType?.selected.questions}
          disabled={submitting}
          values={flow.guestDetails}
          onChange={flow.setGuestDetails}
          onSubmit={flow.handleSubmit}
          onChangeTime={flow.handleChangeTime}
        />
      ) : (
        <>
          {flow.meetingType ? (
            <PublicBookingMeetingTypePicker
              types={flow.meetingType.listed}
              selectedId={flow.meetingType.selected.id}
              shortcutsEnabled={!submitting}
              onSelect={flow.handleSelectMeetingType}
            />
          ) : null}
          <PublicBookingPicker
            monthKey={flow.monthKey}
            timeZone={flow.guestTimeZone}
            maxHorizonDays={page.maxHorizonDays}
            slots={flow.slotsError ? [] : (slotsQuery.data?.slots ?? [])}
            slotsPending={flow.slotsPending}
            slotsError={flow.slotsError}
            slotsFetching={flow.slotsFetching}
            selectedDateKey={flow.selectedDateKey}
            selectedSlotStart={flow.selectedSlotStart}
            slotsHeadingRef={flow.pickerHeadingRef}
            onMonthChange={flow.handleMonthChange}
            onPrefetchMonth={flow.handlePrefetchMonth}
            onSelectDate={flow.handleSelectDay}
            onSelectSlot={flow.handleSelectSlot}
            onJumpToNextAvailable={
              flow.horizonHasOpenSlots === false
                ? undefined
                : () => {
                    void flow.handleJumpToNextAvailable();
                  }
            }
            onRetrySlots={() => {
              void slotsQuery.refetch();
            }}
          />

          {flow.showConflictForm ? (
            <PublicBookingGuestForm
              disabled={submitting}
              submitDisabled={!flow.selectedSlotStart || flow.slotsError}
              durationMinutes={durationMinutes}
              guestTimeZone={flow.guestTimeZone}
              priceLabel={priceLabel}
              cancellationPolicy={cancellationPolicy}
              guestQuestion={pageQuery.data?.guestQuestion ?? null}
              questions={flow.meetingType?.selected.questions}
              values={flow.guestDetails}
              onChange={flow.setGuestDetails}
              onSubmit={flow.handleSubmit}
            />
          ) : flow.selectedSlotStart ? null : (
            <p className="text-sm text-text-muted">
              Select a time to continue.
            </p>
          )}

          <PublicBookingOwnerInbox
            hostTimeZone={page.timeZone}
            slug={username}
          />
        </>
      )}
    </PublicBookingLayout>
  );
}
