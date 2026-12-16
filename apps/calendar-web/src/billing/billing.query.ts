import {
  type QueryClient,
  queryOptions,
  useQuery,
} from "@tanstack/react-query";
import {
  type BillingStatusResponse,
  type BillingSubscriptionResponse,
} from "@core/types/billing.types";
import { type AppConfig } from "@core/types/config.types";
import { AppConfigApi } from "@web/api/app-config.api";
import { BillingApi } from "@web/api/billing.api";

export const billingQueryKeys = {
  status: ["billing", "status"] as const,
  subscription: ["billing", "subscription"] as const,
  config: ["app-config"] as const,
};

export function billingStatusQueryOptions() {
  return queryOptions({
    queryKey: billingQueryKeys.status,
    queryFn: (): Promise<BillingStatusResponse> => BillingApi.getStatus(),
    staleTime: 30_000,
  });
}

export function appConfigQueryOptions() {
  return queryOptions({
    queryKey: billingQueryKeys.config,
    queryFn: () => AppConfigApi.get(),
    staleTime: 60_000,
  });
}

export function useBillingStatusQuery(enabled: boolean) {
  return useQuery({
    ...billingStatusQueryOptions(),
    enabled,
    // Embedded Checkout completes in-page; still refetch on focus so a
    // webhook that lands while the tab is backgrounded shows up immediately.
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state: { data } }) => {
      if (!data?.isCardlessTrial || !data.trialEndsAt) return false;
      return Math.max(1_000, Date.parse(data.trialEndsAt) - Date.now());
    },
  });
}

export function billingSubscriptionQueryOptions() {
  return queryOptions({
    queryKey: billingQueryKeys.subscription,
    queryFn: (): Promise<BillingSubscriptionResponse> =>
      BillingApi.getSubscription(),
    staleTime: 30_000,
  });
}

export function useBillingSubscriptionQuery(enabled: boolean) {
  return useQuery({
    ...billingSubscriptionQueryOptions(),
    enabled,
    refetchOnWindowFocus: "always",
  });
}

export function useAppConfigQuery() {
  return useQuery(appConfigQueryOptions());
}

export function useStripePublishableKey(): string | null {
  return useAppConfigQuery().data?.billing.publishableKey ?? null;
}

/**
 * The operator pause switch. False (paused) whenever config is pending or
 * errored, not just when the server says so, so a slow network never flashes
 * a gate before the real value loads.
 */
export function isBillingEnforced(
  config: { billing: { enforcement: boolean } } | undefined,
): boolean {
  return config?.billing.enforcement === true;
}

/** Hosted signup shows the in-modal trial step when billing is on and enforced. */
export function shouldOfferSignupTrialStep(
  config: AppConfig | undefined,
): boolean {
  return config?.billing.isConfigured === true && isBillingEnforced(config);
}

const STATUS_POLL_MS = 1500;
const STATUS_POLL_WINDOW_MS = 15_000;

type BillingStatusPollOptions = {
  /** Defaults to the billing status query. */
  queryKey?: readonly unknown[];
  /** Runs after every refetch in the window, including the first. */
  onRefetched?: () => void;
  /** Runs once when the polling window closes. */
  onWindowEnd?: () => void;
};

export function startBillingStatusPoll(
  queryClient: QueryClient,
  {
    queryKey = billingQueryKeys.status,
    onRefetched,
    onWindowEnd,
  }: BillingStatusPollOptions = {},
): () => void {
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey }).then(() => {
      onRefetched?.();
    });
  };
  invalidate();
  const interval = window.setInterval(invalidate, STATUS_POLL_MS);
  const timeout = window.setTimeout(() => {
    window.clearInterval(interval);
    onWindowEnd?.();
  }, STATUS_POLL_WINDOW_MS);
  return () => {
    window.clearInterval(interval);
    window.clearTimeout(timeout);
  };
}
