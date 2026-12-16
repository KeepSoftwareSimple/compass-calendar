import { BILLING_PLAN } from "@core/constants/billing.constants";
import { formatBillingMoney } from "@web/billing/billing-display";

export const PRODUCTS_CANONICAL_URL =
  "https://www.compasscalendar.com/products";

export const PRODUCTS_PAGE_TITLE = "Compass products";

export const PRODUCTS_CALENDAR_HEADING = "Compass Calendar";

export const PRODUCTS_CALENDAR_DESCRIPTION =
  "A keyboard calendar that makes scheduling almost fun.";

export const PRODUCTS_MEET_HEADING = "Compass Meet";

export const PRODUCTS_MEET_DESCRIPTION =
  "A simple Calendly alternative. Share a free booking link and let guests pick an open time.";

export const PRODUCTS_CALENDAR_CTA = "See Compass Calendar";

export const PRODUCTS_MEET_CTA = "See meeting pages";

export function productsPlanNoteHtml(): string {
  return `${productsPlanNoteText()} <a href="/pricing" target="_blank" rel="noopener noreferrer">Pricing</a>`;
}

export function productsPlanNoteText(): string {
  const month = formatBillingMoney(
    BILLING_PLAN.DISPLAY_PRICE.amount,
    BILLING_PLAN.DISPLAY_PRICE.currency,
  );
  const interval =
    BILLING_PLAN.DISPLAY_PRICE.interval === "month" ? "mo" : "yr";
  return `Meet includes one free booking link with no card or trial. Try Calendar as a guest, or start a ${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day free trial of the full Compass plan (${month}/${interval}).`;
}
