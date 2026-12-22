import { PublicBookingApi } from "@booking-web/api/public-booking.api";
import { MEET_PAYMENT_STORAGE_KEY } from "@booking-web/booking/meet-checkout.util";
import { PublicBookingStatusMessage } from "@booking-web/booking/PublicBookingStatusMessage";
import { tokenFromGuestActionUrl } from "@booking-web/booking/public-booking-search";
import { ROOT_ROUTES } from "@booking-web/common/constants/routes";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MeetPaymentTokenSchema } from "@core/types/booking.contracts";
import { BusyLabel } from "@web/components/InlineSpinner/BusyLabel";

function readCheckoutToken(): string | undefined {
  try {
    const parsed = MeetPaymentTokenSchema.safeParse(
      sessionStorage.getItem(MEET_PAYMENT_STORAGE_KEY),
    );
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** How long the page keeps checking on its own after a guest returns. */
const PAYMENT_POLL_MS = 90_000;

export function MeetCheckoutReturn({
  onBack,
  cancelledAtStripe,
}: {
  onBack: () => void;
  cancelledAtStripe: boolean;
}) {
  const navigate = useNavigate();
  const [token] = useState(readCheckoutToken);
  const [startedAt, setStartedAt] = useState(Date.now);
  const query = useQuery({
    queryKey: ["meet-payment-status"],
    queryFn: () => PublicBookingApi.getPaymentStatus(token ?? ""),
    enabled: Boolean(token),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchInterval: (current) =>
      Date.now() - startedAt < PAYMENT_POLL_MS &&
      current.state.data?.state === "pending" &&
      !current.state.error
        ? 3500
        : false,
  });
  const cancel = useMutation({
    mutationFn: () => PublicBookingApi.cancelUnpaidCheckout(token ?? ""),
    onSuccess: () => query.refetch(),
  });
  const status = query.data;
  // The scouting pirate stays only while the page is still checking on its
  // own, so a guest is never left watching an animation that stopped asking.
  const [pollEnded, setPollEnded] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Check status resets startedAt, which restarts the window
  useEffect(() => {
    setPollEnded(false);
    const id = window.setTimeout(() => setPollEnded(true), PAYMENT_POLL_MS);
    return () => window.clearTimeout(id);
  }, [startedAt]);
  useEffect(() => {
    if (status?.state !== "booked") return;
    const reservation = status.reservation;
    const actionToken = tokenFromGuestActionUrl(reservation.cancelUrl);
    void navigate({
      to: ROOT_ROUTES.BOOK_CONFIRMED,
      params: { reservationId: reservation.reservationId },
      search: actionToken ? { token: actionToken } : undefined,
      replace: true,
    });
  }, [navigate, status]);

  const state = status?.state;
  const checking =
    Boolean(token) &&
    !query.isError &&
    (state === undefined ||
      state === "booked" ||
      (state === "pending" && (!pollEnded || query.isFetching)));
  const description = !token
    ? "Open this in the same tab you used to pay. If you paid, don’t pay again. Check your email for the confirmation."
    : state === "expired"
      ? "The checkout closed without payment. You can choose another time."
      : state === "refund_failed"
        ? "The meeting could not be booked and the refund needs review. Contact the host and don’t pay again."
        : state === "refunded"
          ? "The meeting could not be booked. Your payment was refunded."
          : state === "refunding"
            ? "The meeting could not be booked. Your payment is being refunded."
            : query.isError
              ? "Compass couldn’t check your payment yet. If you paid, don’t pay again."
              : "Your meeting isn’t confirmed yet. If you completed payment, Compass is checking it now.";
  return (
    <PublicBookingStatusMessage
      title="Booking payment"
      description={description}
      loading={checking}
    >
      <div className="flex flex-wrap gap-4">
        {token && state !== "expired" && state !== "refunded" ? (
          <button
            className="c-focus-ring underline"
            type="button"
            disabled={query.isFetching}
            onClick={() => {
              setStartedAt(Date.now());
              void query.refetch();
            }}
          >
            <BusyLabel busy={query.isFetching}>Check status</BusyLabel>
          </button>
        ) : null}
        {token && cancelledAtStripe && state === "pending" ? (
          <button
            className="c-focus-ring underline"
            type="button"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate()}
          >
            Release unpaid hold
          </button>
        ) : null}
        {cancel.isError ? (
          <p role="alert">
            Could not release the hold. Check payment status before trying
            again.
          </p>
        ) : null}
        {!token || state === "expired" || state === "refunded" ? (
          <button
            className="c-focus-ring underline"
            onClick={onBack}
            type="button"
          >
            Back to meeting page
          </button>
        ) : null}
      </div>
    </PublicBookingStatusMessage>
  );
}
