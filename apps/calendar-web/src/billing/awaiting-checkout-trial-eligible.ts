import {
  getBillingWriteLockStatus,
  isAwaitingCheckoutWriteLocked,
  isBillingWriteLocked,
  setBillingWriteLock,
} from "@web/billing/billing-write-lock";

/**
 * True when the in-modal trial step should open for explore-first
 * `awaiting_checkout`: the module write lock, or a server `BILLING_REQUIRED`
 * refusal. Calendar writes are free, so neither happens for event writes.
 */
export function isAwaitingCheckoutForTrialStep(options?: {
  serverBillingRequired?: boolean;
}): boolean {
  return (
    isAwaitingCheckoutWriteLocked() || options?.serverBillingRequired === true
  );
}

/** Align the module write lock with a server-side billing refusal. */
export function syncAwaitingCheckoutWriteLockFromServer(): void {
  if (
    isBillingWriteLocked() &&
    getBillingWriteLockStatus() === "awaiting_checkout"
  ) {
    return;
  }
  setBillingWriteLock({ locked: true, status: "awaiting_checkout" });
}
