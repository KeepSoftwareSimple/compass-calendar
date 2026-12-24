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
}: {
  form: Pick<AdminPutBookingPageInput, "durationMinutes" | "meetingTypes">;
  enabled: boolean;
  onChange: (patch: Partial<AdminPutBookingPageInput>) => void;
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
  if (!enabled || !status.data || status.data === "unavailable") return null;

  const types = formMeetingTypes(form);
  const ready = status.data === "ready";
  const needsPro = access.kind === "server" && access.isReadOnly;
  const updateType = (id: string, patch: Partial<BookingMeetingType>) =>
    onChange({
      meetingTypes: types.map((type) =>
        type.id === id ? { ...type, ...patch } : type,
      ),
    });

  if (needsPro) {
    return (
      <section className="flex flex-col gap-2" aria-label="Payments">
        <h3 className="font-medium text-text">Pay to book</h3>
        <p className="text-sm text-text-muted">
          Free meetings stay free. Charging for a session is part of Compass
          Pro, and Compass takes no cut of what your guests pay.
        </p>
        <OverlayPanelActionButton
          type="button"
          onClick={() => settingsActions.openSettings("billing")}
        >
          Get Compass Pro
        </OverlayPanelActionButton>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2" aria-label="Payments">
      <h3 className="font-medium text-text">Pay to book</h3>
      {ready ? (
        <>
          <p className="text-sm text-text-muted">
            Set a US dollar price for any meeting type. Leave it blank to keep
            that meeting free. Guests answer your questions before they pay, and
            payments go straight to your Stripe account with no Compass cut.
            Manage refunds in your Stripe Dashboard.
          </p>
          {types.map((type) => (
            <div key={type.id} className="flex flex-col gap-2">
              <MeetPaymentPriceField
                type={type}
                onChange={(paymentPrice) =>
                  updateType(type.id, {
                    paymentPrice,
                    ...(paymentPrice ? {} : { cancellationPolicy: undefined }),
                  })
                }
              />
              {type.paymentPrice ? (
                <MeetCancellationPolicyField
                  type={type}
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
            Connect Stripe to take payment before a guest can book. Payments go
            to your Stripe account.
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
        </>
      )}
    </section>
  );
}
