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
import { formMeetingTypes } from "@web/booking/booking-meeting-types.util";
import { MeetCancellationPolicyField } from "@web/booking/MeetCancellationPolicyField";
import { MeetPaymentPriceField } from "@web/booking/MeetPaymentPriceField";
import { OverlayPanelActionButton } from "@web/components/OverlayPanel/OverlayPanel";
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
    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
      <p className="font-medium text-text">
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
      <OverlayPanelActionButton
        type="button"
        onClick={() => settingsActions.openSettings("billing")}
      >
        Keep accepting payments
      </OverlayPanelActionButton>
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
      <div className="flex flex-col gap-2 border-border border-t pt-2">
        <p className="text-sm text-text-muted">
          Remove a price to offer that meeting for free. Save changes to apply
          it to future bookings. Existing bookings and payments are unchanged.
        </p>
        {paidTypes.map((type) => (
          <div key={type.id} className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-sm text-text">
              {type.label || "Meeting"} · $
              {(type.paymentPrice!.amountMinor / 100).toFixed(2)}
            </p>
            <OverlayPanelActionButton
              type="button"
              onClick={() =>
                updateType(type.id, {
                  paymentPrice: undefined,
                  cancellationPolicy: undefined,
                })
              }
            >
              Make {type.label || "meeting"} free
            </OverlayPanelActionButton>
          </div>
        ))}
      </div>
    ) : null;

  if (unavailable) {
    return (
      <section className="flex flex-col gap-2" aria-label="Payments">
        <h3 className="font-medium text-text">Pay to book</h3>
        <p className="text-sm text-text-muted">
          {status.isError
            ? "Could not check Stripe readiness right now."
            : "Paid bookings are unavailable right now."}{" "}
          Your existing prices are retained until you change them.
        </p>
        {status.isError ? (
          <OverlayPanelActionButton
            type="button"
            disabled={status.isFetching}
            onClick={() => void status.refetch()}
          >
            Retry Stripe check
          </OverlayPanelActionButton>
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
      <section className="flex flex-col gap-2" aria-label="Payments">
        <h3 className="font-medium text-text">Pay to book</h3>
        <p className="text-sm text-text-muted">
          Free meetings stay free.{" "}
          {trial.data?.state === "expired"
            ? "Your 30-day paid-booking trial has ended. Subscribe to resume paid bookings."
            : "Charging for a session is part of Compass Pro."}{" "}
          Compass takes no cut of what your guests pay.
          {trialAvailable ? " You can start a Pro trial without a card." : null}
        </p>
        <OverlayPanelActionButton
          type="button"
          onClick={() => settingsActions.openSettings("billing")}
        >
          {trialAvailable ? "View Pro trial" : "Get Compass Pro"}
        </OverlayPanelActionButton>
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

  return (
    <section className="flex flex-col gap-2" aria-label="Payments">
      <h3 className="font-medium text-text">Pay to book</h3>
      {trialNotice}
      {canStartTrial ? (
        <div className="flex flex-col gap-2 rounded-md border border-border p-3">
          <p className="font-medium text-text">
            Try paid bookings free for 30 days
          </p>
          <p className="text-sm text-text-muted">
            One trial per eligible account. No Compass subscription or card
            required; standard Stripe processing fees apply. Your 30 days start
            once Stripe is ready and you click Start trial. Afterward, set a
            meeting price, save changes and share the paid meeting link.
          </p>
          {ready ? (
            <OverlayPanelActionButton
              type="button"
              disabled={startTrial.isPending}
              onClick={() => startTrial.mutate()}
            >
              Start paid-booking trial
            </OverlayPanelActionButton>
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
          <p className="font-medium text-sm text-text">Stripe connected</p>
          <p className="text-sm text-text-muted">
            Set a US dollar price for any meeting type, or leave it blank to
            keep it free. Guests answer your questions before they pay. Stripe
            processing fees apply; Compass takes no cut.
          </p>
          <p className="text-sm text-text-muted">
            Canceling a meeting does not automatically refund the guest. Issue
            refunds from your Stripe Dashboard.
          </p>
          {paidTypes.length === 0 ? (
            <p className="text-sm text-text-muted">
              Enter a price below, then save changes to publish your first paid
              meeting.
            </p>
          ) : null}
          {types.map((type) => (
            <div key={type.id} className="flex flex-col gap-2">
              <MeetPaymentPriceField
                type={type}
                onInvalidChange={onInvalidChange}
                onChange={(paymentPrice) =>
                  updateType(type.id, { paymentPrice })
                }
              />
              {type.paymentPrice ? (
                <MeetCancellationPolicyField
                  type={type}
                  onInvalidChange={onInvalidChange}
                  onChange={(cancellationPolicy) =>
                    updateType(type.id, { cancellationPolicy })
                  }
                />
              ) : null}
            </div>
          ))}
          {paidTypes.map((type) => {
            const saved = savedTypes.find((item) => item.id === type.id);
            const matchesSaved =
              saved?.paymentPrice?.amountMinor ===
                type.paymentPrice?.amountMinor &&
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
              <div
                key={type.id}
                className="flex flex-col gap-2 rounded-md border border-border p-3"
              >
                <p className="font-medium text-sm text-text">
                  {type.label || "Meeting"} checkout preview
                </p>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-text-muted">
                  <li>Guest selects an available time.</li>
                  <li>
                    Guest enters their details and pays $
                    {(type.paymentPrice!.amountMinor / 100).toFixed(2)} USD on
                    Stripe.
                  </li>
                  <li>The meeting is confirmed after payment succeeds.</li>
                </ol>
                {!matchesSaved ? (
                  <p className="text-sm text-text-muted">
                    Save changes before sharing this price.
                  </p>
                ) : previewUrl ? (
                  <>
                    <a
                      className="c-button c-button-secondary self-start"
                      href={previewUrl.toString()}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Preview {type.label || "meeting"} booking page
                    </a>
                    <p className="text-sm text-text-muted">
                      Opens your published page in a new tab. To preview safely,
                      stop before choosing to pay. No payment is made by opening
                      the page. Share this meeting's link with your first client
                      when ready.
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-text-muted">
                    Check your meeting page status before sharing this price.
                  </p>
                )}
              </div>
            );
          })}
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
          <OverlayPanelActionButton
            type="button"
            disabled={onboarding.isPending}
            onClick={() => onboarding.mutate()}
          >
            {status.data === "setup_required"
              ? "Finish Stripe setup"
              : "Connect Stripe"}
          </OverlayPanelActionButton>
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
