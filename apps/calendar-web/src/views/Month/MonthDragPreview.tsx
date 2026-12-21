import { type MonthDragPreview } from "@web/views/Month/useMonthEventDrag";

export function MonthDragPreviewLayer({
  preview,
}: {
  preview: MonthDragPreview | null;
}) {
  if (!preview) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-50 max-w-[min(16rem,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 rounded-sm border border-border bg-surface px-2 py-1 text-sm text-text shadow-md"
      style={{ left: preview.x, top: preview.y }}
    >
      <span className="block min-h-5 truncate">{preview.label}</span>
    </div>
  );
}
