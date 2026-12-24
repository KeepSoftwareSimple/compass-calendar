import { lazyRouteComponent } from "@tanstack/react-router";

// Lazy: PlanSection and MeetAppView are reachable from the boot graph, so a
// static import would pull the billing referral summary API into every load.
export const LazyReferralInvite = lazyRouteComponent(
  () => import("@web/referral/ReferralInvite"),
  "ReferralInvite",
);
