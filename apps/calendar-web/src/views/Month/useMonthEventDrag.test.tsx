import { afterEach, describe, expect, it, mock } from "bun:test";
import "@testing-library/jest-dom";
import { renderHook, waitFor } from "@testing-library/react";
import { type GridEvent } from "@web/common/types/web.event.types";
import { MONTH_INTERACTION_EVENT_ID_ATTRIBUTE } from "@web/grid/interaction/view-event-registry";
import { MONTH_GRID_DATE_ATTRIBUTE } from "@web/views/Month/month-event-drag.util";

mock.module("@web/common/constants/env.constants", () => ({
  ENV_WEB: { NODE_ENV: "test", PORT: "9080" },
  IS_DEV: true,
  IS_MONTH_PREVIEW_ENABLED: true,
}));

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
mock.module("@web/events/mutations/useUpdateEvent", () => ({
  useUpdateEvent: () => updateEvent,
}));

const calendarLookup = new Map();
mock.module("@web/calendars/useCalendarLookup", () => ({
  useCalendarLookup: () => calendarLookup,
  isGridEventInteractionReadOnly: () => false,
  isGridEventScheduleLocked: () => false,
}));

mock.module(
  "@web/events/recurrence/recurrence-scope-opportunity.store",
  () => ({
    recurrenceScopeOpportunityActions: { settle: () => {} },
  }),
);

const { useMonthEventDrag } = await import(
  "@web/views/Month/useMonthEventDrag"
);

const event: GridEvent = {
  _id: "drag-me",
  endDate: "2026-05-05T10:00:00.000Z",
  isAllDay: false,
  startDate: "2026-05-05T09:00:00.000Z",
  title: "Movable",
} as GridEvent;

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

afterEach(() => {
  document.body.innerHTML = "";
  updateEvent.mockClear();
});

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
    const { grid, button } = gridWithEvent();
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
