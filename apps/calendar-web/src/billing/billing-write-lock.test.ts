import {
  isAwaitingCheckoutWriteLocked,
  isWriteLockedAccess,
  isWriteLockedAtIntent,
  resetBillingWriteLockForTests,
  setBillingWriteLock,
} from "@web/billing/billing-write-lock";
import { type AppAccess } from "@web/billing/useAppAccess";
import { afterEach, describe, expect, it } from "bun:test";

describe("isWriteLockedAccess", () => {
  it("is false for anonymous and self-hosted visitors", () => {
    expect(isWriteLockedAccess({ kind: "open" })).toBe(false);
  });

  it("never locks a signed-in account, since Compass Calendar is free", () => {
    for (const status of [
      "awaiting_checkout",
      "expired",
      "canceled",
      "active",
    ] as const) {
      const access: AppAccess = {
        kind: "server",
        status,
        isReadOnly: status !== "active",
        trialEndsAt: null,
      };
      expect(isWriteLockedAccess(access)).toBe(false);
    }
  });
});

describe("isAwaitingCheckoutWriteLocked", () => {
  afterEach(() => {
    resetBillingWriteLockForTests();
  });

  it("is true only for awaiting_checkout write locks", () => {
    expect(isAwaitingCheckoutWriteLocked()).toBe(false);

    setBillingWriteLock({ locked: true, status: "expired" });
    expect(isAwaitingCheckoutWriteLocked()).toBe(false);

    setBillingWriteLock({ locked: true, status: "awaiting_checkout" });
    expect(isAwaitingCheckoutWriteLocked()).toBe(true);
  });
});

describe("isWriteLockedAtIntent", () => {
  afterEach(() => {
    resetBillingWriteLockForTests();
  });

  it("blocks expired and canceled locks at the key press", () => {
    setBillingWriteLock({ locked: true, status: "expired" });
    expect(isWriteLockedAtIntent()).toBe(true);

    setBillingWriteLock({ locked: true, status: "canceled" });
    expect(isWriteLockedAtIntent()).toBe(true);
  });

  it("lets awaiting_checkout explore until it commits", () => {
    setBillingWriteLock({ locked: true, status: "awaiting_checkout" });
    expect(isWriteLockedAtIntent()).toBe(false);
  });

  it("is false while nothing is locked", () => {
    expect(isWriteLockedAtIntent()).toBe(false);

    setBillingWriteLock({ locked: false, status: "active" });
    expect(isWriteLockedAtIntent()).toBe(false);
  });
});
