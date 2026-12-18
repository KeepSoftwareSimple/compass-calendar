import { type MeetPaymentPrice } from "@core/types/booking.contracts";

export const MEET_PAYMENT_STORAGE_KEY = "compass:meet-checkout";
export const MEET_PAYMENT_CANCEL_HASH = "#meet-payment=cancel";
export const MEET_PAYMENT_RETURN_HASH = "#meet-payment=return";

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
