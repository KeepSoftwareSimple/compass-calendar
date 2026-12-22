import { PublicBookingApi } from "@booking-web/api/public-booking.api";
import {
  MEET_PAYMENT_POLL_MS,
  MEET_PAYMENT_STORAGE_KEY,
  isMeetCheckoutSettling,
  meetCheckoutRefetchInterval,
  meetCheckoutStatusDescription,
} from "@booking-web/booking/meet-checkout.util";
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
      meetCheckoutRefetchInterval({
        state: current.state.data?.state,
        startedAt,
        now: Date.now(),
        hasError: Boolean(current.state.error),
      }),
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
    const id = window.setTimeout(
      () => setPollEnded(true),
      MEET_PAYMENT_POLL_MS,
    );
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
      (isMeetCheckoutSettling(state) && (!pollEnded || query.isFetching)));
  const description = meetCheckoutStatusDescription({
    hasToken: Boolean(token),
    state,
    hasError: query.isError,
    cancelledAtStripe,
  });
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
