import { type PointerEvent } from "react";

const EVENT_ID_ATTRIBUTE = "data-month-interaction-event-id";
export const MONTH_LINKED_HOVER_ATTRIBUTE = "data-month-linked-hover";

/**
 * A multi-day event draws one segment per day, so CSS :hover only lights the
 * segment under the pointer. Mark every segment of the same event in the grid
 * instead, straight on the DOM so hovering never re-renders the month.
 */
function setLinkedHover(segment: HTMLElement, hovered: boolean) {
  const id = segment.getAttribute(EVENT_ID_ATTRIBUTE);
  const grid = segment.closest("table");
  if (!id || !grid) return;
  for (const node of grid.querySelectorAll<HTMLElement>(
    `[${EVENT_ID_ATTRIBUTE}]`,
  )) {
    if (node.getAttribute(EVENT_ID_ATTRIBUTE) !== id) continue;
    if (hovered) node.setAttribute(MONTH_LINKED_HOVER_ATTRIBUTE, "");
    else node.removeAttribute(MONTH_LINKED_HOVER_ATTRIBUTE);
  }
}

export const monthLinkedHoverHandlers = {
  onPointerEnter: (event: PointerEvent<HTMLElement>) =>
    setLinkedHover(event.currentTarget, true),
  onPointerLeave: (event: PointerEvent<HTMLElement>) =>
    setLinkedHover(event.currentTarget, false),
};
