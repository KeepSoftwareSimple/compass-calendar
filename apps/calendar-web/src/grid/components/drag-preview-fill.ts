import { type CSSProperties } from "react";
import { brighten } from "@web/common/styles/color.utils";
import { theme } from "@web/common/styles/theme";
import { useEventPalette } from "@web/common/styles/theme.util";
import { type GridEvent } from "@web/common/types/web.event.types";

/**
 * The fill a card being moved or resized with the mouse shows: the event's
 * own color, one brighten step up (the same step a dragged card gets), with
 * the text color that reads on it. With no event (a new range being drawn)
 * it is the default event color as is, the same fill the draft gets on
 * release, so nothing changes color when the mouse comes up. Both themes
 * resolve through the palette.
 */
export function useDragPreviewFill(
  event: Pick<GridEvent, "color" | "colorHex"> | undefined,
): Pick<CSSProperties, "backgroundColor" | "color"> {
  const { base } = useEventPalette(event?.color, event?.colorHex);
  const fill = event ? brighten(base) : base;
  return { backgroundColor: fill, color: theme.getContrastText(fill) };
}
