import { type CSSProperties, useMemo } from "react";
import dayjs from "@core/util/date/dayjs";
import {
  selectIsPickingAvailability,
  selectOfferedWindows,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { ZIndex } from "@web/common/constants/web.constants";
import { getTimesLabel } from "@web/common/utils/datetime/web.date.util";
import { getBusyPeriodPosition } from "@web/grid/layout/event.position";
import {
  type EventPosition,
  type GridMeasurements,
  type GridVisibleDate,
} from "@web/grid/types/grid.types";

interface GridOfferedWindowsProps {
  measurements: GridMeasurements;
  visibleDates: GridVisibleDate[];
}

interface WindowSegment {
  key: string;
  start: string;
  end: string;
}

/** One segment per visible day a window touches, clamped to that day. */
const splitWindowsByDay = (
  windows: readonly { start: string; end: string }[],
  visibleDates: GridVisibleDate[],
): WindowSegment[] => {
  const segments: WindowSegment[] = [];
  for (const window of windows) {
    const windowStart = dayjs(window.start);
    const windowEnd = dayjs(window.end);
    for (const { date: day, key: dayKey } of visibleDates) {
      const dayStart = day.startOf("day");
      const dayEnd = day.endOf("day");
      if (!windowStart.isBefore(dayEnd) || !windowEnd.isAfter(dayStart)) {
        continue;
      }
      const start = windowStart.isAfter(dayStart) ? windowStart : dayStart;
      const end = windowEnd.isBefore(dayEnd) ? windowEnd : dayEnd;
      segments.push({
        key: `${window.start}-${dayKey}`,
        start: start.format(),
        end: end.format(),
      });
    }
  }
  return segments;
};

/**
 * The times picked to offer, drawn over the timed grid while picking. Inert
 * like busy blocks: pointer events fall through so a drag can start on top
 * of a window. A single-day view spans every calendar column.
 */
export const GridOfferedWindows = ({
  measurements,
  visibleDates,
}: GridOfferedWindowsProps) => {
  const isPicking = useAvailabilityStore(selectIsPickingAvailability);
  const windows = useAvailabilityStore(selectOfferedWindows);
  const segments = useMemo(
    () => splitWindowsByDay(windows, visibleDates),
    [windows, visibleDates],
  );

  if (!isPicking) return null;

  const spanColumns =
    visibleDates.length === 1 && measurements.colWidths.length > 1;

  return (
    <div id="offeredWindows">
      {segments.map((segment) => {
        const position = spanColumns
          ? spanAllColumns(segment, measurements, visibleDates)
          : getBusyPeriodPosition(segment, { measurements, visibleDates });
        const style: CSSProperties = {
          height: position.height || 0,
          left: position.left,
          top: position.top,
          width: position.width || 0,
          zIndex: ZIndex.MAX,
        };
        return (
          <div
            aria-label={`Offered, ${getTimesLabel(segment.start, segment.end)}`}
            className="pointer-events-none absolute rounded-xs border-2 border-accent bg-accent/15"
            key={segment.key}
            role="img"
            style={style}
          />
        );
      })}
    </div>
  );
};

const spanAllColumns = (
  segment: WindowSegment,
  measurements: GridMeasurements,
  visibleDates: GridVisibleDate[],
): EventPosition => {
  const lastColumn = measurements.colWidths.length - 1;
  const first = getBusyPeriodPosition(segment, {
    columnIndex: 0,
    measurements,
    visibleDates,
  });
  const last = getBusyPeriodPosition(segment, {
    columnIndex: lastColumn,
    measurements,
    visibleDates,
  });
  return {
    ...first,
    width: last.left + last.width - first.left,
  };
};
