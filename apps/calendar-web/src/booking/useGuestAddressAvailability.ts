import { useCallback, useEffect, useRef, useState } from "react";
import { BookingApi } from "@web/api/booking.api";

const CHECK_TIMEOUT_MS = 3000;
type CheckResult = "available" | "taken" | "unknown" | "stale";
export type GuestAddressCheckStatus = "idle" | "checking" | "unknown";

/** One bounded read on Continue, never a claim. Edits discard obsolete results. */
export function useGuestAddressAvailability() {
  const [status, setStatus] = useState<GuestAddressCheckStatus>("idle");
  const active = useRef<AbortController | null>(null);
  const abort = useCallback(() => {
    const previous = active.current;
    active.current = null;
    previous?.abort();
  }, []);
  const reset = useCallback(() => {
    abort();
    setStatus("idle");
  }, [abort]);
  useEffect(() => abort, [abort]);

  const check = async (slug: string): Promise<CheckResult> => {
    if (active.current) return "stale";
    const controller = new AbortController();
    active.current = controller;
    setStatus("checking");
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<CheckResult>((resolve) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        resolve("unknown");
      }, CHECK_TIMEOUT_MS);
    });
    const result = await Promise.race([
      BookingApi.checkAddressAvailability(slug, controller.signal).then<
        CheckResult,
        CheckResult
      >(
        (available) => (available ? "available" : "taken"),
        () => "unknown",
      ),
      timeout,
    ]);
    clearTimeout(timeoutId);
    if (active.current !== controller) return "stale";
    active.current = null;
    setStatus(result === "unknown" ? "unknown" : "idle");
    return result;
  };

  return { status, check, reset };
}
