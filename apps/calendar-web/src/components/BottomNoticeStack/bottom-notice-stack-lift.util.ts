/** Horizontal extent of a fixed element, in viewport px. */
export interface HorizontalSpan {
  left: number;
  right: number;
}

const OVERLAP_TOLERANCE_PX = 0.5;

export const spansOverlap = (a: HorizontalSpan, b: HorizontalSpan) =>
  a.left < b.right - OVERLAP_TOLERANCE_PX &&
  b.left < a.right - OVERLAP_TOLERANCE_PX;

/**
 * The sidebar sits to the right of the main column, so the bottom-left stack
 * only reaches its footer when the stack extends past the main column's right
 * edge (narrow viewports). Wide layouts keep the default bottom inset.
 */
export const stackReachesSidebarFooter = (
  stack: HorizontalSpan,
  mainRight: number | null,
) => mainRight !== null && stack.right > mainRight + OVERLAP_TOLERANCE_PX;
