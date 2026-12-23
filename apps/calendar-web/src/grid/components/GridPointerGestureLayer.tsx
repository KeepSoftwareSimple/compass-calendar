import cn from "classnames";
import { getGridCardTimesLabel } from "@web/common/utils/datetime/web.date.util";
import { useDragPreviewFill } from "@web/grid/components/drag-preview-fill";
import {
  type GridPointerGestureOptions,
  useGridPointerGestures,
} from "@web/grid/interaction/use-grid-pointer-gestures";

export function GridPointerGestureLayer(options: GridPointerGestureOptions) {
  const preview = useGridPointerGestures(options);
  // A moved or resized event keeps a shade of its own color; a new range
  // being drawn stays an outlined blank card.
  const fill = useDragPreviewFill(preview?.source);
  if (!preview) return null;
  const { rect, title, schedule, source } = preview;
  const time =
    !schedule.isAllDay && schedule.startDate && schedule.endDate
      ? getGridCardTimesLabel(schedule.startDate, schedule.endDate)
      : null;
  return (
    <div
      aria-hidden="true"
      data-grid-pointer-preview=""
      className={cn(
        "pointer-events-none absolute z-50 overflow-hidden px-1 text-xs",
        source
          ? "rounded-xs shadow-md"
          : "rounded-sm border-2 border-accent bg-background text-text shadow-sm",
      )}
      style={source ? { ...rect, ...fill } : rect}
    >
      <span className="block truncate font-medium">{title}</span>
      {time && rect.height >= 30 && (
        <span className="block truncate">{time}</span>
      )}
    </div>
  );
}
