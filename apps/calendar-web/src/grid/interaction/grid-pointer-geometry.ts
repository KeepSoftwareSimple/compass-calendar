import { gridMinutesFromCivilMidnight } from "@core/util/date/civil-day";
import {
  DATA_TIMED_GRID_ROW,
  ID_ALLDAY_COLUMNS,
  ID_GRID_ALLDAY_ROW,
  ID_GRID_COLUMNS_TIMED,
  ID_GRID_MAIN,
} from "@web/common/constants/web.constants";
import { type GridEvent } from "@web/common/types/web.event.types";
import {
  DRAFT_PADDING_BOTTOM,
  EVENT_ALLDAY_HEIGHT,
  TIMED_EVENT_COLUMN_INSET,
  TIMED_TRACK_ORIGIN_MINUTES,
  timedGridTopPx,
} from "@web/grid/grid.constants";
import {
  GRID_END_MINUTE,
  type GridPointerSlot,
} from "@web/grid/interaction/pointer-schedule";
import {
  applyTimedEventDisplayPosition,
  type TimedDeckLayout,
} from "@web/grid/layout/timed-deck.layout";

export const GRID_POINTER_GRIP = "data-grid-pointer-grip";
// Read by index.css: the whole page shows a live drag's cursor, so it doesn't
// flicker back to an arrow once the pointer leaves the grip or the card.
export const GRID_POINTER_CURSOR = "data-grid-pointer-cursor";
export type Point = { x: number; y: number };
/** A card's horizontal place inside its timed column. */
export type ColumnBox = { inset: number; width: number };
type Column = { date: string; key: string; rect: DOMRect };

const columnsOf = (element: Element | null): Column[] =>
  Array.from(
    element?.querySelectorAll<HTMLElement>("[data-grid-date]") ?? [],
  ).flatMap((node) => {
    const date = node.dataset.gridDate;
    return date
      ? [
          {
            date,
            key: node.dataset.gridColumnKey ?? date,
            rect: node.getBoundingClientRect(),
          },
        ]
      : [];
  });

export function gridPointerGeometry(root: HTMLElement) {
  const timed = root.querySelector<HTMLElement>(`#${ID_GRID_MAIN}`);
  const allDay = root.querySelector<HTMLElement>(`#${ID_GRID_ALLDAY_ROW}`);
  const timedRect = timed?.getBoundingClientRect();
  const allDayRect = allDay?.getBoundingClientRect();
  const gridRect = root.getBoundingClientRect();
  const pixelsPerMinute =
    (timed?.querySelector(`[${DATA_TIMED_GRID_ROW}]`)?.getBoundingClientRect()
      .height ?? 0) / 60;
  const allDayColumns = columnsOf(root.querySelector(`#${ID_ALLDAY_COLUMNS}`));
  const timedColumns = columnsOf(
    root.querySelector(`#${ID_GRID_COLUMNS_TIMED}`),
  );

  const slotAt = (point: Point): GridPointerSlot | null => {
    if (!timedRect || !allDayRect) return null;
    const allDayHit = point.y >= allDayRect.top && point.y < allDayRect.bottom;
    if (
      !allDayHit &&
      (point.y < timedRect.top ||
        point.y >= timedRect.bottom ||
        !pixelsPerMinute)
    )
      return null;
    const column = (allDayHit ? allDayColumns : timedColumns).find(
      ({ rect }) => point.x >= rect.left && point.x < rect.right,
    );
    if (!column || point.x >= gridRect.right || point.x < gridRect.left)
      return null;
    return {
      date: column.date,
      key: column.key,
      row: allDayHit ? "all-day" : "timed",
      minute: allDayHit
        ? 0
        : (point.y - timedRect.top + (timed?.scrollTop ?? 0)) /
            pixelsPerMinute +
          TIMED_TRACK_ORIGIN_MINUTES,
    };
  };

  const position = (
    event: Pick<GridEvent, "startDate" | "endDate" | "isAllDay">,
    slot: GridPointerSlot,
    zone: string,
    sourceTop?: number,
    box?: ColumnBox,
  ) => {
    if (!event.startDate || !event.endDate) return null;
    const day = event.isAllDay ? event.startDate.slice(0, 10) : slot.date;
    if (event.isAllDay) {
      const col = allDayColumns.find(({ key }) => key === slot.key);
      if (!col || !allDayRect) return null;
      const span = allDayColumns.filter(
        ({ date }) => date >= day && date < event.endDate!.slice(0, 10),
      );
      // In Day view every column shares a date; only paint the target calendar.
      const singleDay = allDayColumns.every(({ date }) => date === col.date);
      const edges = singleDay ? [col] : span;
      const first = edges[0];
      const last = edges.at(-1);
      if (!first || !last) return null;
      const top = Math.max(
        allDayRect.top,
        Math.min(
          sourceTop ?? allDayRect.top + 2,
          allDayRect.bottom - EVENT_ALLDAY_HEIGHT,
        ),
      );
      return {
        left: first.rect.left - gridRect.left + 2,
        top: top - gridRect.top,
        width: last.rect.right - first.rect.left - 4,
        height: Math.min(EVENT_ALLDAY_HEIGHT, allDayRect.bottom - top),
      };
    }

    const col = timedColumns.find(({ key }) => key === slot.key);
    if (!col || !timed || !timedRect || !pixelsPerMinute) return null;
    const start = gridMinutesFromCivilMidnight(event.startDate, zone);
    const end = gridMinutesFromCivilMidnight(event.endDate, zone);
    const bottomMinute = end === 0 ? GRID_END_MINUTE : end;
    const origin = timedRect.top - timed.scrollTop;
    const top = Math.max(
      timedRect.top,
      origin + timedGridTopPx(start, pixelsPerMinute * 60),
    );
    const bottom = Math.min(
      timedRect.bottom,
      origin +
        timedGridTopPx(bottomMinute, pixelsPerMinute * 60) -
        DRAFT_PADDING_BOTTOM,
    );
    if (bottom <= top) return null;
    const { inset, width } = timedPreviewBox(col.rect.width, box);
    return {
      left: col.rect.left - gridRect.left + inset,
      top: top - gridRect.top,
      width,
      height: bottom - top,
    };
  };
  const boxIn = (columnKey: string, rect: DOMRect): ColumnBox | undefined => {
    const col = timedColumns.find(({ key }) => key === columnKey);
    if (!col) return undefined;
    const inset = Math.max(0, rect.left - col.rect.left);
    return { inset, width: Math.min(rect.width, col.rect.width - inset) };
  };
  // Where a card with this overlap layout sits in a column, matching how the
  // grid draws saved cards (applyTimedEventDisplayPosition).
  const deckBox = (
    columnKey: string,
    deckLayout: TimedDeckLayout | null,
  ): ColumnBox | undefined => {
    const col = timedColumns.find(({ key }) => key === columnKey);
    if (!col) return undefined;
    const { left, width } = applyTimedEventDisplayPosition(
      {
        height: 0,
        left: TIMED_EVENT_COLUMN_INSET,
        top: 0,
        width: Math.max(0, col.rect.width - TIMED_EVENT_COLUMN_INSET * 2),
      },
      deckLayout,
    );
    return { inset: left, width };
  };
  // Nothing sits below the timed grid, so a pointer past its bottom keeps
  // aiming at the last visible minute. A gesture pinned to one column
  // (create, resize) also keeps its column and the grid's top edge.
  const pinToTimed = (point: Point, columnKey?: string): Point => {
    if (!timedRect) return point;
    const column = columnKey
      ? timedColumns.find(({ key }) => key === columnKey)
      : undefined;
    return pinPointToTimedGrid(point, timedRect, column?.rect);
  };

  const pageDirection = (point: Point, zone: number): 1 | -1 | null => {
    const row = [allDayRect, timedRect].find(
      (rect) => rect && point.y >= rect.top && point.y < rect.bottom,
    );
    if (
      !row ||
      point.x < gridRect.left - zone ||
      point.x > gridRect.right + zone
    )
      return null;
    const firstColumn = timedColumns[0];
    if (!firstColumn) return null;
    if (point.x <= firstColumn.rect.left + zone) return -1;
    return point.x >= gridRect.right - zone ? 1 : null;
  };

  return {
    boxIn,
    deckBox,
    pageDirection,
    pinToTimed,
    position,
    slotAt,
    timed,
    timedRect,
  };
}

type Box = Pick<DOMRect, "top" | "bottom" | "left" | "right">;

/**
 * Where a timed preview sits across its column. A new range fills the
 * column; a moved or resized card keeps the place and width the overlap
 * layout gave it, so a narrow card doesn't balloon to full width mid-drag.
 */
export function timedPreviewBox(
  columnWidth: number,
  box?: ColumnBox,
): ColumnBox {
  if (!box)
    return {
      inset: TIMED_EVENT_COLUMN_INSET,
      width: columnWidth - TIMED_EVENT_COLUMN_INSET * 2,
    };
  const inset = Math.min(box.inset, Math.max(0, columnWidth - 1));
  return {
    inset,
    width: Math.max(1, Math.min(box.width, columnWidth - inset)),
  };
}

export function pinPointToTimedGrid(
  point: Point,
  timedRect: Box,
  column?: Box,
): Point {
  const bottom = timedRect.bottom - 1;
  if (!column) return { x: point.x, y: Math.min(point.y, bottom) };
  return {
    x: Math.max(column.left, Math.min(point.x, column.right - 1)),
    y: Math.max(timedRect.top, Math.min(point.y, bottom)),
  };
}
