import { renderHook } from "@testing-library/react";
import {
  getBillingWriteLockStatus,
  isBillingWriteLocked,
  resetBillingWriteLockForTests,
} from "@web/billing/billing-write-lock";
import { type AppAccess } from "@web/billing/useAppAccess";
import { useSyncBillingWriteLock } from "@web/billing/useBillingWriteLock";
import { afterEach, describe, expect, it, mock } from "bun:test";

const accessState: {
  access: AppAccess;
  celebrating: boolean;
} = {
  access: { kind: "open" },
  celebrating: false,
};

mock.module("@web/billing/useAppAccess", () => ({
  useAppAccess: () => accessState.access,
}));

mock.module("@web/billing/checkout-celebration.store", () => ({
  selectIsCelebrating: () => accessState.celebrating,
  useCheckoutCelebrationStore: (selector: (state: unknown) => unknown) =>
    selector({}),
}));

describe("useSyncBillingWriteLock", () => {
  afterEach(() => {
    resetBillingWriteLockForTests();
    accessState.access = { kind: "open" };
    accessState.celebrating = false;
  });

  it("never locks calendar writes for a read-only billing status", () => {
    for (const status of ["awaiting_checkout", "expired"] as const) {
      accessState.access = {
        kind: "server",
        status,
        isReadOnly: true,
        trialEndsAt: null,
      };

      const { unmount } = renderHook(() => useSyncBillingWriteLock());

      expect(isBillingWriteLocked()).toBe(false);
      expect(getBillingWriteLockStatus()).toBe(status);
      unmount();
    }
  });
});
