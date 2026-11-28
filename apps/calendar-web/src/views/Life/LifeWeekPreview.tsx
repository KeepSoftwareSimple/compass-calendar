import { formatDateInputValue, getLifeDotLabel } from "@core/life/life-math";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import { LifeWeekEvents } from "@web/views/Life/LifeWeekEvents";

const weekDates = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

interface Props {
  week: number | null;
  start: Date | null;
  historical: boolean;
}

export function LifeWeekPreview({ week, start, historical }: Props) {
  const end = start && new Date(start);
  end?.setDate(end.getDate() + 6);
  const date = start ? formatDateInputValue(start) : null;
  return (
    <section
      aria-label="Week preview"
      className="border-border border-y py-3 text-xs"
    >
      <div className="mb-2 flex min-h-6 items-center justify-between gap-2">
        <h2 className="font-medium text-text">Selected week</h2>
        {date && !historical && (
          <span className="inline-flex pointer-coarse:hidden items-center gap-1.5 text-text-muted">
            <ShortcutKeys keys="Enter" announce />
            <span>Open week</span>
          </span>
        )}
      </div>
      <p aria-live="polite" className="text-text-muted">
        {start && end && week !== null ? (
          <>
            {getLifeDotLabel(week + 1)}
            <span className="block text-text">
              {weekDates.formatRange(start, end)}
            </span>
          </>
        ) : (
          "Select a week to see its events."
        )}
      </p>
      {date && (
        <div className="mt-3">
          <LifeWeekEvents date={date} historical={historical} />
        </div>
      )}
    </section>
  );
}
