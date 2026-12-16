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
  "A simple Calendly alternative. Share one link, guests pick an open time, and the meeting lands on your calendar.";

export const PRODUCTS_CALENDAR_CTA = "See Compass Calendar";

export const PRODUCTS_MEET_CTA = "See meeting pages";

export function productsPlanNoteHtml(): string {
  const month = formatBillingMoney(
    BILLING_PLAN.DISPLAY_PRICE.amount,
    BILLING_PLAN.DISPLAY_PRICE.currency,
  );
  const interval =
    BILLING_PLAN.DISPLAY_PRICE.interval === "month" ? "mo" : "yr";
  return `Both are included in the same Compass plan (${month}/${interval}, ${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day free trial, cancel anytime). <a href="/pricing" target="_blank" rel="noopener noreferrer">Pricing</a>`;
}

export function productsPlanNoteText(): string {
  const month = formatBillingMoney(
    BILLING_PLAN.DISPLAY_PRICE.amount,
    BILLING_PLAN.DISPLAY_PRICE.currency,
  );
  const interval =
    BILLING_PLAN.DISPLAY_PRICE.interval === "month" ? "mo" : "yr";
  return `Both are included in the same Compass plan (${month}/${interval}, ${BILLING_PLAN.TRIAL_LENGTH_DAYS}-day free trial, cancel anytime).`;
}
