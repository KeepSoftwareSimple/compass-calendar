import {
  formatBookingMonthHeading,
  isBookingMonthAvailable,
  shiftBookingMonthKey,
} from "@booking-web/booking/public-booking.format";
import { CaretLeftIcon } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import dayjs from "@core/util/date/dayjs";

interface PublicBookingMonthNavProps {
  monthKey: string;
  timeZone: string;
  maxHorizonDays: number;
  todayKey?: string;
  onMonthChange: (monthKey: string) => void;
  onPrefetchMonth: (monthKey: string) => void;
}

export function PublicBookingMonthNav({
  monthKey,
  timeZone,
  maxHorizonDays,
  todayKey,
  onMonthChange,
  onPrefetchMonth,
}: PublicBookingMonthNavProps) {
  const previousMonthKey = shiftBookingMonthKey(monthKey, -1, timeZone);
  const nextMonthKey = shiftBookingMonthKey(monthKey, 1, timeZone);
  const now = todayKey ? dayjs.tz(todayKey, timeZone).startOf("day") : dayjs();
  const canGoPrevious = isBookingMonthAvailable(
    previousMonthKey,
    timeZone,
    maxHorizonDays,
    now,
  );
  const canGoNext = isBookingMonthAvailable(
    nextMonthKey,
    timeZone,
    maxHorizonDays,
    now,
  );
  const prefetchIfEnabled = (enabled: boolean, target: string) => {
    if (enabled) {
      onPrefetchMonth(target);
    }
  };
  const monthNavButtonClass =
    "c-focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 py-2 font-medium text-sm text-text transition-colors hover:bg-surface-panel disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <nav
      aria-labelledby="booking-month-heading"
      className="flex items-center justify-between gap-2"
    >
      <button
        type="button"
        aria-label="Previous month"
        disabled={!canGoPrevious}
        onClick={() => onMonthChange(previousMonthKey)}
        onMouseEnter={() => prefetchIfEnabled(canGoPrevious, previousMonthKey)}
        onFocus={() => prefetchIfEnabled(canGoPrevious, previousMonthKey)}
        className={monthNavButtonClass}
      >
        <CaretLeftIcon aria-hidden size={18} />
      </button>
      <h2
        id="booking-month-heading"
        className="font-medium text-base text-text"
      >
        {formatBookingMonthHeading(monthKey, timeZone)}
      </h2>
      <button
        type="button"
        aria-label="Next month"
        disabled={!canGoNext}
        onClick={() => onMonthChange(nextMonthKey)}
        onMouseEnter={() => prefetchIfEnabled(canGoNext, nextMonthKey)}
        onFocus={() => prefetchIfEnabled(canGoNext, nextMonthKey)}
        className={monthNavButtonClass}
      >
        <CaretRightIcon aria-hidden size={18} />
      </button>
    </nav>
  );
}
