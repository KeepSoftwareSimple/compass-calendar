import { PublicBookingApi } from "@booking-web/api/public-booking.api";
import { getErrorStatus } from "@booking-web/api/public-booking-http";
import {
  PUBLIC_BOOKING_TEXT_LINK_CLASS,
  PublicBookingLayout,
} from "@booking-web/booking/PublicBookingLayout";
import { PublicBookingSlotSummary } from "@booking-web/booking/PublicBookingSlotSummary";
import {
  PUBLIC_BOOKING_HEADING_CLASS,
  PublicBookingStatusMessage,
} from "@booking-web/booking/PublicBookingStatusMessage";
import { usePublicBookingReservationQuery } from "@booking-web/booking/public-booking.query";
import {
  PUBLIC_BOOKING_RESERVATION_LOADING,
  type PublicBookingReservationView,
  publicBookingMeetingNotFound,
  resolvePublicBookingReservationView,
} from "@booking-web/booking/public-booking.view";
import { useBookingDocumentTitle } from "@booking-web/booking/use-booking-document-title";
import { useBookingHeadingFocus } from "@booking-web/booking/use-booking-heading-focus";
import { ROOT_ROUTES } from "@booking-web/common/constants/routes";
import { useBookingShortcut } from "@booking-web/shortcuts/useBookingShortcut";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BOOKING_CANCEL_REASON_MAX_LENGTH } from "@core/types/booking.contracts";
import { track } from "@web/auth/posthog/track";
import { BusyLabel } from "@web/components/InlineSpinner/BusyLabel";

type CancelActionState =
  | "idle"
  | "cancelling"
  | "cancelled"
  | "not-found"
  | "error";

const BOOKING_NOT_FOUND = publicBookingMeetingNotFound(
  "This cancel link may be invalid or already used.",
);

const BOOKING_CANCELED = {
  title: "Meeting canceled",
  description: "Your appointment has been canceled. You can close this page.",
} as const;

const BOOKING_CANCELLING = {
  title: "Canceling this meeting",
  description:
    "We are still removing this appointment from the host calendar. You can close this page or retry if it takes too long.",
} as const;

const BOOKING_CANCEL_FAILED = {
  title: "Could not cancel meeting",
  description: "Please try again or use the link from your calendar invite.",
} as const;

const resolveCancelPageView = (
  canLoad: boolean,
  action: CancelActionState,
  reservationQuery: ReturnType<typeof usePublicBookingReservationQuery>,
): PublicBookingReservationView => {
  if (!canLoad || action === "not-found") {
    return { kind: "status", ...BOOKING_NOT_FOUND };
  }
  if (action === "cancelled") return { kind: "status", ...BOOKING_CANCELED };
  if (action === "error") return { kind: "status", ...BOOKING_CANCEL_FAILED };
  return resolvePublicBookingReservationView(reservationQuery, {
    loading: PUBLIC_BOOKING_RESERVATION_LOADING,
    notFound: BOOKING_NOT_FOUND,
    loadFailed: BOOKING_CANCEL_FAILED,
    cancelled: BOOKING_CANCELED,
    cancelling: BOOKING_CANCELLING,
  });
};

export function PublicBookingCancelPage() {
  const { reservationId } = useParams({ from: ROOT_ROUTES.BOOK_CANCEL });
  const search = useSearch({ from: ROOT_ROUTES.BOOK_CANCEL });
  const navigate = useNavigate();
  const token = search.token ?? "";
  const canLoad = Boolean(reservationId && token);
  const reservationQuery = usePublicBookingReservationQuery(
    canLoad ? reservationId : "",
    canLoad ? token : "",
  );
  const [action, setAction] = useState<CancelActionState>("idle");
  const [reason, setReason] = useState("");
  const headingRef = useBookingHeadingFocus(
    `${action}:${reservationQuery.status}:${reservationQuery.data?.status ?? ""}`,
  );
  const inFlightRef = useRef(false);
  useBookingDocumentTitle("Cancel meeting");

  const handleConfirm = useCallback(async () => {
    if (!reservationId || !token || inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    setAction("cancelling");

    try {
      const trimmedReason = reason.trim();
      await PublicBookingApi.cancelReservation(reservationId, {
        token,
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      });
      track("booking_reservation_cancelled", {
        duration_minutes: reservationQuery.data?.durationMinutes ?? 0,
      });
      setAction("cancelled");
    } catch (error) {
      if (getErrorStatus(error) === 404) {
        setAction("not-found");
        return;
      }
      inFlightRef.current = false;
      setAction("error");
    }
  }, [reservationId, token, reason, reservationQuery.data?.durationMinutes]);

  useEffect(() => {
    if (!canLoad || action !== "idle") {
      return;
    }
    if (reservationQuery.data?.status !== "cancelling") {
      return;
    }
    void handleConfirm();
  }, [action, canLoad, handleConfirm, reservationQuery.data?.status]);

  const handleRetry = () => {
    inFlightRef.current = false;
    setAction("idle");
  };

  const view = resolveCancelPageView(canLoad, action, reservationQuery);
  const busy = action === "cancelling";
  const isConfirmView = view.kind === "reservation";

  // Escape on the confirm view returns to the confirmation page. OverlayPanel
  // (if any) peels first. In-flight cancel must not navigate or abort.
  useBookingShortcut(
    "Escape",
    (event) => {
      if (!isConfirmView || inFlightRef.current || !reservationId) {
        return;
      }
      event.preventDefault();
      void navigate({
        to: ROOT_ROUTES.BOOK_CONFIRMED,
        params: { reservationId },
        search: token ? { token } : undefined,
      });
    },
    { enabled: isConfirmView && !busy, ignoreInputs: false },
  );

  if (view.kind === "status") {
    const bookingSlug = reservationQuery.data?.bookingSlug;
    const showRetry = action === "error";
    const showRebook =
      (action === "cancelled" ||
        reservationQuery.data?.status === "cancelled") &&
      action !== "error" &&
      action !== "not-found" &&
      Boolean(bookingSlug);
    return (
      <PublicBookingStatusMessage {...view}>
        {showRetry ? (
          <button
            type="button"
            className="c-button c-button-primary mt-6"
            onClick={handleRetry}
          >
            Retry
          </button>
        ) : null}
        {showRebook && bookingSlug ? (
          <a
            href={`/meet/${bookingSlug}`}
            className={`${PUBLIC_BOOKING_TEXT_LINK_CLASS} mt-4`}
          >
            Meet another time
          </a>
        ) : null}
      </PublicBookingStatusMessage>
    );
  }

  const { reservation } = view;
  return (
    <PublicBookingLayout
      branding={reservation.branding}
      showAttribution={reservation.showAttribution}
      footerSurface="cancel"
    >
      <section
        aria-busy={busy}
        aria-labelledby="booking-cancel-heading"
        className="c-welcome-step-in"
      >
        <h1
          ref={headingRef}
          id="booking-cancel-heading"
          tabIndex={-1}
          className={PUBLIC_BOOKING_HEADING_CLASS}
        >
          Cancel this meeting?
        </h1>
        <p className="mt-2 text-sm text-text">
          You are canceling a meeting with {reservation.hostDisplayName}.
        </p>
        <p className="mt-2 text-sm text-text-muted">
          This will remove the appointment from the host calendar.
        </p>
        <div className="mt-4">
          <PublicBookingSlotSummary
            durationMinutes={reservation.durationMinutes}
            slotStart={reservation.slotStart}
            timeZone={reservation.guestTimeZone}
          />
        </div>
        <label className="mt-4 flex flex-col gap-1 text-sm">
          <span className="text-text-muted">
            Reason for canceling (optional)
          </span>
          <textarea
            rows={3}
            maxLength={BOOKING_CANCEL_REASON_MAX_LENGTH}
            value={reason}
            disabled={busy}
            onChange={(event) => setReason(event.target.value)}
            className="c-field"
          />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handleConfirm();
          }}
          className="c-button c-button-primary mt-6"
        >
          <BusyLabel busy={busy}>
            {busy ? "Canceling..." : "Cancel this meeting"}
          </BusyLabel>
        </button>
      </section>
    </PublicBookingLayout>
  );
}
