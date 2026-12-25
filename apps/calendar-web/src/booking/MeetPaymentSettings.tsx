import { useMutation, useQuery } from "@tanstack/react-query";
import {
  type AdminPutBookingPageInput,
  type BookingMeetingType,
} from "@core/types/booking.contracts";
import { BookingApi } from "@web/api/booking.api";
import { useAppAccess } from "@web/billing/useAppAccess";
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
}: {
  form: Pick<AdminPutBookingPageInput, "durationMinutes" | "meetingTypes">;
  enabled: boolean;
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
  const onboarding = useMutation({
    mutationFn: BookingApi.startPaymentsOnboarding,
    onSuccess: (url) => window.location.assign(url),
  });
  const types = formMeetingTypes(form);
  const paidTypes = types.filter((type) => type.paymentPrice !== undefined);
  const unavailable =
    status.isError || status.data === "unavailable" || !status.data;
  if (!enabled || status.isPending || (unavailable && paidTypes.length === 0))
    return null;

  const ready = status.data === "ready" && !status.isError;
  const needsPro = access.kind === "server" && access.isReadOnly;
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
        {recoveryActions}
      </section>
    );
  }

  if (needsPro) {
    const trialAvailable = access.status === "awaiting_checkout";
    return (
      <section className="flex flex-col gap-2" aria-label="Payments">
        <h3 className="font-medium text-text">Pay to book</h3>
        <p className="text-sm text-text-muted">
          Free meetings stay free. Charging for a session is part of Compass
          Pro, and Compass takes no cut of what your guests pay.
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
            Your paid meeting types cannot accept new bookings on the free plan.
          </p>
        ) : null}
        {recoveryActions}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2" aria-label="Payments">
      <h3 className="font-medium text-text">Pay to book</h3>
      {ready ? (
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
        </>
      ) : (
        <>
          <p className="text-sm text-text-muted">
            {status.data === "setup_required"
              ? "Stripe is connected but cannot accept card payments yet. Finish setup to start charging."
              : "Connect a US Stripe account to take card payments before guests book. Stripe processing fees apply; Compass takes no cut."}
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
