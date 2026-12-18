import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";

export const BETA_BADGE_TOOLTIP = "Still in beta. Things may change.";

/** Small marker for a view that is still in beta; hover says so. */
export function BetaBadge() {
  return (
    <TooltipWrapper asChild description={BETA_BADGE_TOOLTIP}>
      <span className="inline-flex shrink-0 items-center rounded border border-border px-1 py-px font-medium text-text-muted text-xs leading-none">
        Beta
      </span>
    </TooltipWrapper>
  );
}
