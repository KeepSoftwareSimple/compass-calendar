import {
  type MeetCheckoutStatusSchema,
  type MeetPaymentPrice,
} from "@core/types/booking.contracts";

export const MEET_PAYMENT_STORAGE_KEY = "compass:meet-checkout";
export const MEET_PAYMENT_CANCEL_HASH = "#meet-payment=cancel";
export const MEET_PAYMENT_RETURN_HASH = "#meet-payment=return";
export const MEET_PAYMENT_POLL_MS = 90_000;

export const makeMeetCheckoutToken = (): string =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

export const formatMeetPrice = (price: MeetPaymentPrice): string =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: price.currency.toUpperCase(),
  }).format(price.amountMinor / 100);

type MeetCheckoutState = ReturnType<
  typeof MeetCheckoutStatusSchema.parse
>["state"];

export const isMeetCheckoutSettling = (
  state: MeetCheckoutState | undefined,
): boolean => state === "pending" || state === "refunding";

/** Pending booking and refund settlement may finish after the return redirect. */
export function meetCheckoutRefetchInterval(input: {
  state: MeetCheckoutState | undefined;
  startedAt: number;
  now: number;
  hasError: boolean;
}): 3500 | false {
  return input.now - input.startedAt < MEET_PAYMENT_POLL_MS &&
    isMeetCheckoutSettling(input.state) &&
    !input.hasError
    ? 3500
    : false;
}

export function meetCheckoutStatusDescription(input: {
  hasToken: boolean;
  state: MeetCheckoutState | undefined;
  hasError: boolean;
  cancelledAtStripe: boolean;
}): string {
  if (!input.hasToken) {
    return "Open this in the same tab you used to pay. If you paid, don’t pay again. Check your email for the confirmation.";
  }
  switch (input.state) {
    case "expired":
      return "The checkout closed without payment. You can choose another time.";
    case "refund_failed":
      return "The meeting could not be booked and the refund needs review. Contact the host and don’t pay again.";
    case "refunded":
      return "The meeting could not be booked. Your payment was refunded.";
    case "refunding":
      return "The meeting could not be booked. Your payment is being refunded.";
  }
  if (input.hasError) {
    return "Compass couldn’t check your payment yet. If you paid, don’t pay again.";
  }
  if (input.cancelledAtStripe && input.state === "pending") {
    return "You returned from checkout. Your meeting isn’t confirmed. Release the unpaid hold to choose another time, or check the status if you paid.";
  }
  return "Your meeting isn’t confirmed yet. If you completed payment, Compass is checking it now.";
}
