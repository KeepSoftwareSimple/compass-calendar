import { type BillingSubscriptionStatus } from "@core/types/user.types";
import { type AppAccess } from "@web/billing/useAppAccess";

type BillingWriteLockState = {
  locked: boolean;
  status: BillingSubscriptionStatus | null;
};

const unlocked: BillingWriteLockState = { locked: false, status: null };

let state: BillingWriteLockState = unlocked;

/**
 * Compass Calendar is free, so billing never locks calendar writes. A
 * read-only billing status (no paid access) only gates paid Compass Meetings
 * features.
 */
export function isWriteLockedAccess(_access: AppAccess): boolean {
  return false;
}

export function setBillingWriteLock(next: BillingWriteLockState): void {
  state = next;
}

export function isBillingWriteLocked(): boolean {
  return state.locked;
}

export function getBillingWriteLockStatus(): BillingSubscriptionStatus | null {
  return state.status;
}

export function isAwaitingCheckoutWriteLocked(): boolean {
  return (
    isBillingWriteLocked() &&
    getBillingWriteLockStatus() === "awaiting_checkout"
  );
}

/**
 * Write-locked for UI that blocks before intent (shortcuts, palette).
 *
 * Explore-first `awaiting_checkout`: those users may start drafts and edit
 * locally, so their gate opens on commit (mutations) instead. Expired and
 * canceled accounts are blocked at the key press.
 */
export function isWriteLockedAtIntent(): boolean {
  return isBillingWriteLocked() && !isAwaitingCheckoutWriteLocked();
}

export function resetBillingWriteLockForTests(): void {
  state = unlocked;
}
