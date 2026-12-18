import { useMutation, useQuery } from "@tanstack/react-query";
import {
  type AdminPutBookingPageInput,
  type BookingMeetingType,
} from "@core/types/booking.contracts";
import { BookingApi } from "@web/api/booking.api";
import { formMeetingTypes } from "@web/booking/booking-meeting-types.util";
import { MeetPaymentPriceField } from "@web/booking/MeetPaymentPriceField";
import { OverlayPanelActionButton } from "@web/components/OverlayPanel/OverlayPanel";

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
  const onboarding = useMutation({
    mutationFn: BookingApi.startPaymentsOnboarding,
    onSuccess: (url) => window.location.assign(url),
  });
  if (!enabled || !status.data || status.data === "unavailable") return null;

  const types = formMeetingTypes(form);
  const ready = status.data === "ready";
  const setPrice = (
    id: string,
    paymentPrice: BookingMeetingType["paymentPrice"],
  ) =>
    onChange({
      meetingTypes: types.map((type) =>
        type.id === id ? { ...type, paymentPrice } : type,
      ),
    });

  return (
    <section className="flex flex-col gap-2" aria-label="Payments">
      <h3 className="font-medium text-text">Pay to book</h3>
      {ready ? (
        <>
          <p className="text-sm text-text-muted">
            Set a US dollar price for any meeting type. Leave it blank to keep
            that meeting free. Manage guest refunds in your Stripe Dashboard.
          </p>
          {types.map((type) => (
            <MeetPaymentPriceField
              key={type.id}
              type={type}
              onChange={(price) => setPrice(type.id, price)}
            />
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
