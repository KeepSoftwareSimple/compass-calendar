import { afterAll, afterEach, describe, expect, it, mock } from "bun:test";
import "@testing-library/jest-dom";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { type GridEvent } from "@web/common/types/web.event.types";
import { MONTH_INTERACTION_EVENT_ID_ATTRIBUTE } from "@web/grid/interaction/view-event-registry";
import { MONTH_GRID_DATE_ATTRIBUTE } from "@web/views/Month/month-event-drag.util";

const actualUpdate = await import("@web/events/mutations/useUpdateEvent");
const updateEvent = mock(
  (
    _payload: unknown,
    _immediate: unknown,
    callbacks?: { onOptimisticApplied?: () => void },
  ) => {
    callbacks?.onOptimisticApplied?.();
    return true;
  },
);
let updateMocked = true;
mock.module("@web/events/mutations/useUpdateEvent", () => ({
  ...actualUpdate,
  useUpdateEvent: () =>
    updateMocked
      ? updateEvent
      : // biome-ignore lint/correctness/useHookAtTopLevel: mock.module delegate restored in afterAll
        actualUpdate.useUpdateEvent(),
}));

const actualCalendar = await import("@web/calendars/useCalendarLookup");
const testCalendarLookup = new Map();
let calendarMocked = true;
mock.module("@web/calendars/useCalendarLookup", () => ({
  ...actualCalendar,
  useCalendarLookup: () =>
    calendarMocked
      ? testCalendarLookup
      : // biome-ignore lint/correctness/useHookAtTopLevel: mock.module delegate restored in afterAll
        actualCalendar.useCalendarLookup(),
  isGridEventInteractionReadOnly: (
    ...args: Parameters<typeof actualCalendar.isGridEventInteractionReadOnly>
  ) =>
    calendarMocked
      ? false
      : actualCalendar.isGridEventInteractionReadOnly(...args),
  isGridEventScheduleLocked: (
    ...args: Parameters<typeof actualCalendar.isGridEventScheduleLocked>
  ) =>
    calendarMocked ? false : actualCalendar.isGridEventScheduleLocked(...args),
}));

const actualRecurrence = await import(
  "@web/events/recurrence/recurrence-scope-opportunity.store"
);
let recurrenceMocked = true;
mock.module(
  "@web/events/recurrence/recurrence-scope-opportunity.store",
  () => ({
    ...actualRecurrence,
    recurrenceScopeOpportunityActions: recurrenceMocked
      ? {
          ...actualRecurrence.recurrenceScopeOpportunityActions,
          settle: () => {},
        }
      : actualRecurrence.recurrenceScopeOpportunityActions,
  }),
);

const { useMonthEventDrag } = await import(
  "@web/views/Month/useMonthEventDrag"
);

afterAll(() => {
  updateMocked = false;
  calendarMocked = false;
  recurrenceMocked = false;
  mock.restore();
});

const event: GridEvent = {
  _id: "drag-me",
  endDate: "2026-05-05T10:00:00.000Z",
  isAllDay: false,
  startDate: "2026-05-05T09:00:00.000Z",
  title: "Movable",
} as GridEvent;

const originalElementFromPoint = document.elementFromPoint.bind(document);

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  updateEvent.mockClear();
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: originalElementFromPoint,
  });
});

function gridWithEvent() {
  const grid = document.createElement("div");
  const cell = document.createElement("td");
  cell.setAttribute(MONTH_GRID_DATE_ATTRIBUTE, "2026-05-05");
  const targetCell = document.createElement("td");
  targetCell.setAttribute(MONTH_GRID_DATE_ATTRIBUTE, "2026-05-07");
  document.body.append(targetCell);

  const button = document.createElement("button");
  button.setAttribute(MONTH_INTERACTION_EVENT_ID_ATTRIBUTE, "drag-me");
  button.textContent = "Movable";
  cell.append(button);
  grid.append(cell);
  document.body.append(grid);
  return { grid, button, targetCell };
}

describe("useMonthEventDrag", () => {
  it("commits a move through useUpdateEvent with deferred series ask", async () => {
    const { grid, button, targetCell } = gridWithEvent();
    const gridRef = { current: grid };
    const eventsById = new Map([["drag-me", event]]);
    const onNudgeApplied = mock(() => {});

    renderHook(() =>
      useMonthEventDrag({
        gridRef,
        eventsById,
        enabled: true,
        onNudgeApplied,
        onNudgeRolledBack: () => {},
      }),
    );

    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => targetCell,
    });

    const pointerId = 42;
    button.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 10,
        clientY: 10,
        pointerId,
      }),
    );
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 30,
        clientY: 10,
        pointerId,
      }),
    );
    window.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        clientX: 30,
        clientY: 10,
        pointerId,
      }),
    );

    await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(1));
    expect(updateEvent.mock.calls[0]?.[0]).toMatchObject({
      scopeAsk: "deferred",
      event: expect.objectContaining({ _id: "drag-me" }),
    });
    expect(onNudgeApplied).toHaveBeenCalled();
  });

  it("cancels an active drag on Escape without mutating", async () => {
    const { grid, button } = gridWithEvent();
    const gridRef = { current: grid };

    const eventsById = new Map([["drag-me", event]]);
    const { result } = renderHook(() =>
      useMonthEventDrag({
        gridRef,
        eventsById,
        enabled: true,
        onNudgeApplied: () => {},
        onNudgeRolledBack: () => {},
      }),
    );

    const pointerId = 7;
    button.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 0,
        clientY: 0,
        pointerId,
      }),
    );
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 20,
        clientY: 0,
        pointerId,
      }),
    );
    result.current.cancelActiveDrag();
    window.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        clientX: 20,
        clientY: 0,
        pointerId,
      }),
    );

    expect(updateEvent).not.toHaveBeenCalled();
  });

  it("exposes consumeClick after a drag so clicks do not reopen the event", () => {
    const { grid, button, targetCell } = gridWithEvent();
    const gridRef = { current: grid };
    const { result } = renderHook(() =>
      useMonthEventDrag({
        gridRef,
        eventsById: new Map([["drag-me", event]]),
        enabled: true,
        onNudgeApplied: () => {},
        onNudgeRolledBack: () => {},
      }),
    );

    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => targetCell,
    });

    const pointerId = 3;
    button.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 0,
        clientY: 0,
        pointerId,
      }),
    );
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        clientX: 20,
        clientY: 0,
        pointerId,
      }),
    );
    window.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        clientX: 0,
        clientY: 0,
        pointerId,
      }),
    );

    expect(result.current.consumeClick("drag-me")).toBe(true);
    expect(result.current.consumeClick("drag-me")).toBe(false);
  });
});
