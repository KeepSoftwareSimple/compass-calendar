import { EventTitleText } from "@web/events/EventTitleText";
import { useDragPreviewFill } from "@web/grid/components/drag-preview-fill";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";
import { useMonthEventDrag } from "@web/views/Month/useMonthEventDrag";

/**
 * Owns Month's mouse gestures and what they draw. It is its own component so
 * a drag only ever re-renders the preview, never the month behind it.
 */
export function MonthPointerGestureLayer(
  options: Parameters<typeof useMonthEventDrag>[0],
) {
  const { cancelActiveDrag, isPointerSession, preview, previewRef } =
    useMonthEventDrag(options);
  useAppShortcut(
    "Escape",
    (event) => {
      cancelActiveDrag();
      event.preventDefault();
      event.stopPropagation();
    },
    { enabled: isPointerSession },
  );
  // The dragged event's own color, a shade up, instead of a blank chip.
  const fill = useDragPreviewFill(preview?.event);
  if (!preview) return null;
  const { bars, event, height, width } = preview;
  const title = event.title ?? "";
  const className =
    "pointer-events-none fixed z-50 flex items-center overflow-hidden rounded-sm px-1 text-xs shadow-md";
  if (bars)
    return bars.map(({ date, ...box }) => (
      <div
        aria-hidden
        className={className}
        key={date}
        style={{ ...box, height, ...fill }}
      >
        <span className="truncate">
          <EventTitleText title={title} />
        </span>
      </div>
    ));
  return (
    <div
      aria-hidden
      className={`${className} top-0 left-0 will-change-transform`}
      ref={previewRef}
      style={{ width, height, ...fill }}
    >
      <span className="truncate">
        <EventTitleText title={title} />
      </span>
    </div>
  );
}
