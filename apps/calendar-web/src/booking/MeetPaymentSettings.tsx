import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { BILLING_PLAN } from "@core/constants/billing.constants";
import {
  type AdminGetBookingPageResponse,
  type AdminPutBookingPageInput,
  type BookingMeetingType,
} from "@core/types/booking.contracts";
import { BookingApi } from "@web/api/booking.api";
import { formatBillingPriceLine } from "@web/billing/billing-display";
import { useAppAccess } from "@web/billing/useAppAccess";
import { bookingQueryKeys } from "@web/booking/booking.query";
import {
  BOOKING_CARD_CLASS_NAME,
  BOOKING_SECONDARY_BUTTON_CLASS_NAME,
  BOOKING_SECTION_CLASS_NAME,
  BOOKING_SECTION_HEADING_CLASS_NAME,
} from "@web/booking/booking-form.styles";
import { formMeetingTypes } from "@web/booking/booking-meeting-types.util";
import { MeetCancellationPolicyField } from "@web/booking/MeetCancellationPolicyField";
import { MeetPaymentPriceField } from "@web/booking/MeetPaymentPriceField";
import { settingsActions } from "@web/settings/settings.store";

export function MeetPaymentSettings({
  form,
  enabled,
  onChange,
  onInvalidChange,
  savedPage,
  isBookable,
}: {
  form: Pick<AdminPutBookingPageInput, "durationMinutes" | "meetingTypes">;
  enabled: boolean;
  savedPage: AdminGetBookingPageResponse | null;
  isBookable: boolean;
  onChange: (patch: Partial<AdminPutBookingPageInput>) => void;
  onInvalidChange: (id: string, invalid: boolean) => void;
}) {
  const status = useQuery({
    queryKey: ["booking", "payments"],
    queryFn: BookingApi.getPaymentsStatus,
    enabled,
    retry: false,
  });
  const access = useAppAccess();
  const queryClient = useQueryClient();
  const trialKey = bookingQueryKeys.paymentTrial;
  const trial = useQuery({
    queryKey: trialKey,
    queryFn: BookingApi.getPaymentTrial,
    enabled,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.state === "active" ? 60_000 : false,
  });
  const trialState = trial.data?.state;
  useEffect(() => {
    if (trialState === "active" || trialState === "expired")
      void queryClient.invalidateQueries({ queryKey: bookingQueryKeys.status });
  }, [queryClient, trialState]);
  const startTrial = useMutation({
    mutationFn: BookingApi.startPaymentTrial,
    onSuccess: (result) => queryClient.setQueryData(trialKey, result),
  });
  const onboarding = useMutation({
    mutationFn: BookingApi.startPaymentsOnboarding,
    onSuccess: (url) => window.location.assign(url),
  });
  const types = formMeetingTypes(form);
  const paidTypes = types.filter((type) => type.paymentPrice !== undefined);
  const savedTypes = savedPage ? formMeetingTypes(savedPage) : [];
  const unavailable =
    status.isError || status.data === "unavailable" || !status.data;
  if (
    !enabled ||
    status.isPending ||
    trial.isPending ||
    (unavailable &&
      !status.isError &&
      paidTypes.length === 0 &&
      trial.data?.state !== "active")
  )
    return null;

  const ready = status.data === "ready" && !status.isError;
  const activeTrial =
    trial.data?.state === "active" && Date.parse(trial.data.endsAt) > Date.now()
      ? trial.data
      : undefined;
  const needsPro =
    access.kind === "server" && access.isReadOnly && !activeTrial;
  const canStartTrial =
    trial.data?.state === "available" &&
    access.kind === "server" &&
    (access.isReadOnly || access.isCardlessTrial);
  const trialNotice = activeTrial ? (
    <div className={BOOKING_CARD_CLASS_NAME}>
      <p className="font-medium text-sm text-text">
        Free paid-booking trial ends{" "}
        {new Date(activeTrial.endsAt).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZoneName: "short",
        })}
      </p>
      <p className="text-sm text-text-muted">
        You won't be charged automatically. To keep accepting payments after
        your trial, subscribe for{" "}
        {formatBillingPriceLine(BILLING_PLAN.DISPLAY_PRICE)}. Otherwise, new
        paid bookings pause. Your free meeting types and existing bookings stay
        available.
      </p>
      <button
        className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
        type="button"
        onClick={() => settingsActions.openSettings("billing")}
      >
        Keep accepting payments
      </button>
    </div>
  ) : null;
  const updateType = (id: string, patch: Partial<BookingMeetingType>) =>
    onChange({
      meetingTypes: types.map((type) =>
        type.id === id ? { ...type, ...patch } : type,
      ),
    });

  // A former paying host must be able to recover their link without
  // re-subscribing or reconnecting Stripe. Conversion is a draft edit only;
  // the ordinary Save action persists it and never refunds old bookings.
  const recoveryActions =
    paidTypes.length > 0 ? (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-text-muted">
          Remove a price to offer that meeting for free. Save changes to apply
          it to future bookings. Existing bookings and payments are unchanged.
        </p>
        <ul className="flex flex-col gap-2">
          {paidTypes.map((type) => (
            <li key={type.id} className="flex items-center gap-3">
              <p className="min-w-0 flex-1 truncate text-sm text-text">
                {type.label || "Meeting"} · $
                {(type.paymentPrice!.amountMinor / 100).toFixed(2)}
              </p>
              <button
                className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
                type="button"
                onClick={() =>
                  updateType(type.id, {
                    paymentPrice: undefined,
                    cancellationPolicy: undefined,
                  })
                }
              >
                Make {type.label || "meeting"} free
              </button>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  const heading = (status?: string) => (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h3 className={BOOKING_SECTION_HEADING_CLASS_NAME}>Pay to book</h3>
      {status ? <p className="text-sm text-text-muted">{status}</p> : null}
    </div>
  );

  if (unavailable) {
    return (
      <section className={BOOKING_SECTION_CLASS_NAME} aria-label="Payments">
        {heading()}
        <p className="text-sm text-text-muted">
          {status.isError
            ? "Could not check Stripe readiness right now."
            : "Paid bookings are unavailable right now."}{" "}
          Your existing prices are retained until you change them.
        </p>
        {status.isError ? (
          <button
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            type="button"
            disabled={status.isFetching}
            onClick={() => void status.refetch()}
          >
            Retry Stripe check
          </button>
        ) : null}
        {trialNotice}
        {recoveryActions}
      </section>
    );
  }

  if (needsPro && !canStartTrial) {
    const trialAvailable =
      trial.isError &&
      access.kind === "server" &&
      access.status === "awaiting_checkout";
    return (
      <section className={BOOKING_SECTION_CLASS_NAME} aria-label="Payments">
        {heading()}
        <p className="text-sm text-text-muted">
          Free meetings stay free.{" "}
          {trial.data?.state === "expired"
            ? "Your 30-day paid-booking trial has ended. Subscribe to resume paid bookings."
            : "Charging for a session is part of Compass Pro."}{" "}
          Compass takes no cut of what your guests pay.
          {trialAvailable ? " You can start a Pro trial without a card." : null}
        </p>
        <button
          className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
          type="button"
          onClick={() => settingsActions.openSettings("billing")}
        >
          {trialAvailable ? "View Pro trial" : "Get Compass Pro"}
        </button>
        {paidTypes.length > 0 ? (
          <p className="text-sm text-text-muted">
            New bookings for your paid meeting types are paused. Existing
            bookings and payments are unchanged.
          </p>
        ) : null}
        {recoveryActions}
      </section>
    );
  }

  const checkoutPreview = (type: BookingMeetingType) => {
    const saved = savedTypes.find((item) => item.id === type.id);
    const matchesSaved =
      saved?.paymentPrice?.amountMinor === type.paymentPrice?.amountMinor &&
      saved?.label === type.label &&
      saved?.durationMinutes === type.durationMinutes &&
      saved?.cancellationPolicy === type.cancellationPolicy &&
      saved?.hidden === type.hidden;
    const previewUrl =
      matchesSaved && savedPage?.enabled && isBookable
        ? new URL(savedPage.bookingUrl)
        : null;
    previewUrl?.searchParams.set("type", type.id);
    return (
      <div className={BOOKING_CARD_CLASS_NAME}>
        <p className="font-medium text-sm text-text">
          {type.label || "Meeting"} checkout preview
        </p>
        <p className="text-sm text-text-muted">
          Guests pick a time, enter their details and pay $
          {(type.paymentPrice!.amountMinor / 100).toFixed(2)} USD on Stripe. The
          meeting is confirmed once payment succeeds.
        </p>
        {!matchesSaved ? (
          <p className="text-sm text-text-muted">
            Save changes before sharing this price.
          </p>
        ) : previewUrl ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <a
              className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
              href={previewUrl.toString()}
              rel="noopener noreferrer"
              target="_blank"
            >
              Preview {type.label || "meeting"} booking page
            </a>
            <p className="text-sm text-text-muted">
              Opens in a new tab. Nothing is charged unless you pay.
            </p>
          </div>
        ) : (
          <p className="text-sm text-text-muted">
            Check your meeting page status before sharing this price.
          </p>
        )}
      </div>
    );
  };

  return (
    <section className={BOOKING_SECTION_CLASS_NAME} aria-label="Payments">
      {heading(ready ? "Stripe connected" : undefined)}
      {trialNotice}
      {canStartTrial ? (
        <div className={BOOKING_CARD_CLASS_NAME}>
          <p className="font-medium text-sm text-text">
            Try paid bookings free for 30 days
          </p>
          <p className="text-sm text-text-muted">
            One trial per eligible account. No Compass subscription or card
            required; standard Stripe processing fees apply. Your 30 days start
            once Stripe is ready and you click Start trial. Afterward, set a
            meeting price, save changes and share the paid meeting link.
          </p>
          {ready ? (
            <button
              className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
              type="button"
              disabled={startTrial.isPending}
              onClick={() => startTrial.mutate()}
            >
              Start paid-booking trial
            </button>
          ) : null}
          {startTrial.isError ? (
            <p role="alert" className="text-error text-sm">
              Could not start the trial. Try again.
            </p>
          ) : null}
        </div>
      ) : null}
      {ready && needsPro ? (
        recoveryActions
      ) : ready ? (
        <>
          <p className="text-sm text-text-muted">
            Set a US dollar price for any meeting type, or leave it blank to
            keep it free. Stripe processing fees apply; Compass takes no cut.
            Canceling a meeting does not automatically refund the guest. Issue
            refunds from your Stripe Dashboard.
          </p>
          <div className="flex flex-col gap-2">
            <div
              aria-hidden="true"
              className="flex justify-between gap-3 text-sm text-text-muted"
            >
              <span>Meeting type</span>
              <span className="w-32">Price (USD)</span>
            </div>
            <ul aria-label="Meeting prices" className="flex flex-col gap-3">
              {types.map((type) => (
                <li key={type.id} className="flex flex-col gap-3">
                  <MeetPaymentPriceField
                    type={type}
                    onInvalidChange={onInvalidChange}
                    onChange={(paymentPrice) =>
                      updateType(type.id, { paymentPrice })
                    }
                  />
                  {type.paymentPrice ? (
                    <div className="flex flex-col gap-3 border-border border-l-2 pl-3">
                      <MeetCancellationPolicyField
                        type={type}
                        onInvalidChange={onInvalidChange}
                        onChange={(cancellationPolicy) =>
                          updateType(type.id, { cancellationPolicy })
                        }
                      />
                      {checkoutPreview(type)}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-text-muted">
            {status.data === "setup_required"
              ? "Stripe is connected but cannot accept card payments yet. Finish setup to start charging."
              : "Connect a US Stripe account to take card payments before guests book. Stripe processing fees apply; Compass takes no cut."}{" "}
            You can leave and come back here to finish setup. Your free meeting
            link does not require Stripe.
          </p>
          <button
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            type="button"
            disabled={onboarding.isPending}
            onClick={() => onboarding.mutate()}
          >
            {status.data === "setup_required"
              ? "Finish Stripe setup"
              : "Connect Stripe"}
          </button>
          {onboarding.isError ? (
            <p role="alert" className="text-error text-sm">
              Could not open Stripe. Try again.
            </p>
          ) : null}
          {recoveryActions}
        </>
      )}
    </section>
  );
}
