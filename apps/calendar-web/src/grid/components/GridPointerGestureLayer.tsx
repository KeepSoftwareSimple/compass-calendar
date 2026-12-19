import { getGridCardTimesLabel } from "@web/common/utils/datetime/web.date.util";
import {
  type GridPointerGestureOptions,
  useGridPointerGestures,
} from "@web/grid/interaction/use-grid-pointer-gestures";

export function GridPointerGestureLayer(options: GridPointerGestureOptions) {
  const preview = useGridPointerGestures(options);
  if (!preview) return null;
  const { rect, title, schedule } = preview;
  const time =
    !schedule.isAllDay && schedule.startDate && schedule.endDate
      ? getGridCardTimesLabel(schedule.startDate, schedule.endDate)
      : null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-50 overflow-hidden rounded-sm border-2 border-accent bg-background px-1 text-text text-xs shadow-sm"
      style={rect}
    >
      <span className="block truncate font-medium">{title}</span>
      {time && rect.height >= 30 && (
        <span className="block truncate">{time}</span>
      )}
    </div>
  );
}
