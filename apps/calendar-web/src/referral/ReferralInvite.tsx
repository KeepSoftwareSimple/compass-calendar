import { type FC, useEffect, useState } from "react";
import { useSession } from "@web/auth/compass/session/useSession";
import { track } from "@web/auth/posthog/track";
import { useStripePublishableKey } from "@web/billing/billing.query";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";
import {
  formatReferralStats,
  REFERRAL_FRIEND_DISCOUNT_NOTE,
  REFERRAL_HEADING,
  REFERRAL_PITCH,
} from "@web/referral/referral.copy";
import { useReferralSummaryQuery } from "@web/referral/referral.query";

export type ReferralSurface = "billing" | "meet" | "palette";

const COPIED_FEEDBACK_MS = 2_000;

/**
 * "Give a month, get a month": the signed-in account's invite link with a
 * copy button. Sits quietly at the end of Settings > Billing and the Meet
 * app. Renders nothing where referrals don't exist (self-hosted, signed out)
 * or while the offer is unavailable.
 */
export const ReferralInvite: FC<{
  surface: Exclude<ReferralSurface, "palette">;
}> = ({ surface }) => {
  const { authenticated } = useSession();
  const publishableKey = useStripePublishableKey();
  const query = useReferralSummaryQuery(authenticated && !!publishableKey);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const summary = query.data;
  if (!summary?.credit) return null;
  const stats = formatReferralStats(summary.signedUp, summary.rewarded);

  return (
    <section
      aria-labelledby={`referral-heading-${surface}`}
      className="flex flex-col gap-2 border-border border-t pt-4"
    >
      <h2
        className="font-normal text-sm text-text"
        id={`referral-heading-${surface}`}
      >
        {REFERRAL_HEADING}
      </h2>
      {summary.referredDiscountPending ? (
        <p className="text-sm text-text-muted">
          {REFERRAL_FRIEND_DISCOUNT_NOTE}
        </p>
      ) : null}
      <p className="text-sm text-text-muted">{REFERRAL_PITCH}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Your invite link"
          className="c-focus-ring min-h-9 min-w-0 flex-1 rounded border border-border bg-surface-panel px-2 text-sm text-text"
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          value={summary.url}
        />
        <button
          className="c-button c-button-secondary"
          onClick={async () => {
            const didCopy = await copyText(summary.url);
            if (didCopy) track("referral_link_copied", { surface });
            setCopied(didCopy);
          }}
          type="button"
        >
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      {stats ? <p className="text-text-muted text-xs">{stats}</p> : null}
    </section>
  );
};
