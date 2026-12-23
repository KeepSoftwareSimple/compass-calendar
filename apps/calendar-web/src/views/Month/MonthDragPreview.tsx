import { useDragPreviewFill } from "@web/grid/components/drag-preview-fill";
import { type MonthDragPreview } from "@web/views/Month/useMonthEventDrag";

export function MonthDragPreviewLayer({
  preview,
}: {
  preview: MonthDragPreview | null;
}) {
  // The dragged event's own color, a shade up, instead of a blank chip.
  const fill = useDragPreviewFill(preview?.event);
  if (!preview) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-50 max-w-[min(16rem,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 rounded-sm px-2 py-1 text-sm shadow-md"
      style={{ left: preview.x, top: preview.y, ...fill }}
    >
      <span className="block min-h-5 truncate">{preview.label}</span>
    </div>
  );
}
