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
  // being drawn takes the default event color, with no outline.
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
        "pointer-events-none absolute z-50 overflow-hidden rounded-xs px-1 text-xs",
        source ? "shadow-md" : "shadow-sm",
      )}
      style={{ ...rect, ...fill }}
    >
      {time && rect.height < 30 ? (
        // Too short for two lines: the time leads, since it is what changes.
        <span className="block truncate font-medium">
          {time} {title}
        </span>
      ) : (
        <>
          <span className="block truncate font-medium">{title}</span>
          {time && <span className="block truncate">{time}</span>}
        </>
      )}
    </div>
  );
}
