import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/csr/ArrowUpRight";
import { getLifeDotLabel } from "@core/life/life-math";
import { ID_LIFE_WEEK_EVENTS } from "@web/common/constants/web.constants";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import { pageJumpAttrs } from "@web/shortcuts/page-jump/page-jump.targets";
import { formatLifeWeekRange } from "@web/views/Life/formatLifeWeekRange";
import { LifeWeekEvents } from "@web/views/Life/LifeWeekEvents";

interface Props {
  week: number;
  date: string;
  historical: boolean;
  onOpenWeek?: () => void;
}

export function LifeWeekPreview({ week, date, historical, onOpenWeek }: Props) {
  return (
    <section aria-label="Week preview" className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-border border-b px-5 pb-3">
        <div aria-live="polite">
          <p className="text-text-muted text-xs">{getLifeDotLabel(week + 1)}</p>
          <h2 className="font-semibold text-text">
            {formatLifeWeekRange(date)}
          </h2>
        </div>
        {onOpenWeek && (
          <TooltipWrapper description="Open week in calendar" shortcut="Enter">
            <button
              type="button"
              aria-label="Open week in calendar"
              className="c-button c-button-secondary gap-1.5 rounded-md px-2.5 py-1.5 text-xs"
              onClick={onOpenWeek}
            >
              Open week
              <ArrowUpRightIcon aria-hidden="true" size={14} />
            </button>
          </TooltipWrapper>
        )}
      </div>
      <section
        key={date}
        aria-label="Week events"
        id={ID_LIFE_WEEK_EVENTS}
        {...pageJumpAttrs("life-week-events")}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the event list.
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3 [scrollbar-color:var(--color-border-strong)_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2"
      >
        <LifeWeekEvents date={date} historical={historical} />
      </section>
    </section>
  );
}
