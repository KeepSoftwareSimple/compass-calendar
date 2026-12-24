import { type FC, type ReactNode, Suspense } from "react";
import { type ReferralSurface } from "@web/referral/ReferralInvite";
import { LazyReferralInvite } from "@web/referral/ReferralInvite.lazy";

type ReferralInviteBoundaryProps = {
  surface: Exclude<ReferralSurface, "palette">;
  fallback?: ReactNode;
};

/** Local Suspense so referral chunk load does not blank Billing or Meet. */
export const ReferralInviteBoundary: FC<ReferralInviteBoundaryProps> = ({
  surface,
  fallback = null,
}) => (
  <Suspense fallback={fallback}>
    <LazyReferralInvite surface={surface} />
  </Suspense>
);
