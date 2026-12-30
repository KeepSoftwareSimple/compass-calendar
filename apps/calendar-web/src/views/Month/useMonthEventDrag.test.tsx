import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook } from "@testing-library/react";
import { act, createElement, type PropsWithChildren } from "react";
import { type Event } from "@core/types/event.contracts";
import { type GridEvent } from "@web/common/types/web.event.types";
import { eventQueryKeys } from "@web/events/queries/event.query.keys";
import { eventToGridEvent } from "@web/events/queries/event.view-model";
import { hasLearnedModMoveThisOnly } from "@web/events/recurrence/mod-move-this-only-hint";
import {
  recurrenceScopeOpportunityActions,
  useRecurrenceScopeOpportunityStore,
} from "@web/events/recurrence/recurrence-scope-opportunity.store";
import { MONTH_INTERACTION_EVENT_ID_ATTRIBUTE } from "@web/grid/interaction/view-event-registry";
import { MONTH_GRID_DATE_ATTRIBUTE } from "@web/views/Month/month-event-drag.util";
import {
  MONTH_DRAG_SOURCE_ATTRIBUTE,
  MONTH_DROP_DAY_ATTRIBUTE,
  useMonthEventDrag,
} from "@web/views/Month/useMonthEventDrag";
import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";

// Real providers and the real update path: no mock.module, so this file can
// share a bun process with every other web test.
const EVENT_ID = "64b000000000000000000001";
const CALENDAR_ID = "64b000000000000000000099";
const SERIES_ID = "64b000000000000000000002";
const WEEK_KEY = eventQueryKeys.week({
  source: "local",
  start: "2026-05-03T00:00:00.000Z",
  end: "2026-05-10T00:00:00.000Z",
});

const cachedEvent = {
  id: EVENT_ID,
  calendarId: CALENDAR_ID,
  content: { kind: "details", title: "Movable", description: "" },
  schedule: {
    kind: "timed",
    start: "2026-05-05T09:00:00.000Z",
    end: "2026-05-05T10:00:00.000Z",
    timeZone: "UTC",
  },
  recurrence: { kind: "single" },
  updatedAt: null,
};

const gridEvent = {
  _id: EVENT_ID,
  endDate: "2026-05-05T10:00:00.000Z",
  isAllDay: false,
  startDate: "2026-05-05T09:00:00.000Z",
  title: "Movable",
} as GridEvent;

const originalElementFromPoint = document.elementFromPoint.bind(document);

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  useRecurrenceScopeOpportunityStore.setState({ opportunity: null });
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: originalElementFromPoint,
  });
});

// One occurrence of a daily series, with its master cached beside it.
const cachedOccurrence = {
  ...cachedEvent,
  recurrence: { kind: "occurrence", seriesId: SERIES_ID },
};
const cachedSeries = {
  ...cachedEvent,
  id: SERIES_ID,
  recurrence: { kind: "series", rules: ["RRULE:FREQ=DAILY;COUNT=5"] },
};

function setup({
  enabled = true,
  recurring = false,
}: {
  enabled?: boolean;
  recurring?: boolean;
} = {}) {
  let currentEnabled = enabled;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(
    WEEK_KEY,
    recurring
      ? {
          ids: [EVENT_ID, SERIES_ID],
          entities: { [EVENT_ID]: cachedOccurrence, [SERIES_ID]: cachedSeries },
        }
      : { ids: [EVENT_ID], entities: { [EVENT_ID]: cachedEvent } },
  );
  let sourceEvent = recurring
    ? eventToGridEvent(cachedOccurrence as unknown as Event)
    : gridEvent;
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client }, children);

  const grid = document.createElement("div");
  const cell = document.createElement("td");
  cell.setAttribute(MONTH_GRID_DATE_ATTRIBUTE, "2026-05-05");
  const targetCell = document.createElement("td");
  targetCell.setAttribute(MONTH_GRID_DATE_ATTRIBUTE, "2026-05-07");

  const button = document.createElement("button");
  button.setAttribute(MONTH_INTERACTION_EVENT_ID_ATTRIBUTE, EVENT_ID);
  button.textContent = "Movable";
  cell.append(button);
  grid.append(cell, targetCell);
  document.body.append(grid);

  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => targetCell,
  });

  const onNudgeApplied = mock(() => {});
  // Stable like MonthView's useRef: a fresh object each render would re-run
  // the hook's effect and drop an in-flight drag's window listeners.
  const gridRef = { current: grid };
  const hook = renderHook(
    () =>
      useMonthEventDrag({
        gridRef,
        eventsById: new Map([[EVENT_ID, sourceEvent]]),
        enabled: currentEnabled,
        onNudgeApplied,
        onNudgeRolledBack: () => {},
      }),
    { wrapper },
  );

  const cachedStart = () =>
    (
      client.getQueryData<{
        entities: Record<string, { schedule: { start: string } }>;
      }>(WEEK_KEY)?.entities[EVENT_ID]?.schedule.start ?? ""
    ).slice(0, 10);

  const setEnabled = (next: boolean) => {
    currentEnabled = next;
    hook.rerender();
  };

  // What the grid renders for the event, e.g. after a refetch or once the
  // optimistic move reaches the view.
  const setRendered = (next: GridEvent) => {
    sourceEvent = next;
    act(() => hook.rerender());
  };

  return {
    button,
    targetCell,
    grid,
    hook,
    onNudgeApplied,
    cachedStart,
    setEnabled,
    setRendered,
  };
}

const pointer = (
  target: EventTarget,
  type: string,
  x: number,
  pointerId = 1,
  modifiers: { metaKey?: boolean } = {},
) => {
  const fire = () => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        clientX: x,
        clientY: 0,
        pointerId,
        pointerType: "mouse",
        ...modifiers,
      }),
    );
  };
  act(fire);
};

const click = (target: EventTarget) =>
  act(() => {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  });

const countClicks = (target: EventTarget) => {
  const onClick = mock(() => {});
  target.addEventListener("click", onClick);
  return onClick;
};

const settleAsync = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
};

/** Counts live window listeners for the pointer events a drag tracks. */
function trackWindowListeners() {
  const live = new Set<unknown>();
  const add = window.addEventListener;
  const remove = window.removeEventListener;
  const tracked = new Set(["pointermove", "pointerup", "pointercancel"]);
  window.addEventListener = function (
    this: Window,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (tracked.has(type)) live.add(listener);
    return add.call(this, type, listener, options);
  } as typeof window.addEventListener;
  window.removeEventListener = function (
    this: Window,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ) {
    if (tracked.has(type)) live.delete(listener);
    return remove.call(this, type, listener, options);
  } as typeof window.removeEventListener;
  return {
    count: () => live.size,
    restore: () => {
      window.addEventListener = add;
      window.removeEventListener = remove;
    },
  };
}

describe("useMonthEventDrag", () => {
  it("commits a move through the real update path and settles the series ask", async () => {
    const settle = spyOn(recurrenceScopeOpportunityActions, "settle");
    const { button, hook, onNudgeApplied, cachedStart } = setup();

    pointer(button, "pointerdown", 10, 42);
    pointer(window, "pointermove", 30, 42);
    expect(hook.result.current.isDragging).toBe(true);
    pointer(window, "pointerup", 30, 42);
    await settleAsync();

    expect(cachedStart()).toBe("2026-05-07");
    expect(onNudgeApplied).toHaveBeenCalledTimes(1);
    expect(settle).toHaveBeenCalledTimes(1);
    expect(hook.result.current.isDragging).toBe(false);
    settle.mockRestore();
  });

  it("saves a drop after a refetch rewrites the same times in another zone", async () => {
    const { button, cachedStart, setRendered } = setup();

    pointer(button, "pointerdown", 10, 42);
    pointer(window, "pointermove", 30, 42);
    setRendered({
      ...gridEvent,
      startDate: "2026-05-05T03:00:00-06:00",
      endDate: "2026-05-05T04:00:00-06:00",
    });
    pointer(window, "pointerup", 30, 42);
    await settleAsync();

    expect(cachedStart()).toBe("2026-05-07");
  });

  it("keeps the dragged chip faded until the saved move renders", async () => {
    const { button, hook, cachedStart, setRendered } = setup();

    pointer(button, "pointerdown", 10, 42);
    pointer(window, "pointermove", 30, 42);
    pointer(window, "pointerup", 30, 42);
    await settleAsync();

    expect(cachedStart()).toBe("2026-05-07");
    expect(hook.result.current.isDragging).toBe(false);
    expect(button).toHaveAttribute(MONTH_DRAG_SOURCE_ATTRIBUTE);
    expect(hook.result.current.preview).not.toBeNull();

    setRendered({
      ...gridEvent,
      startDate: "2026-05-07T09:00:00.000Z",
      endDate: "2026-05-07T10:00:00.000Z",
    });

    expect(button).not.toHaveAttribute(MONTH_DRAG_SOURCE_ATTRIBUTE);
    expect(hook.result.current.preview).toBeNull();
  });

  it("asks whether a moved repeat applies to the series", async () => {
    const { button, cachedStart } = setup({ recurring: true });

    pointer(button, "pointerdown", 10, 43);
    pointer(window, "pointermove", 30, 43);
    pointer(window, "pointerup", 30, 43);
    await settleAsync();

    expect(cachedStart()).toBe("2026-05-07");
    expect(
      useRecurrenceScopeOpportunityStore.getState().opportunity?.kind,
    ).toBe("replace");
    expect(hasLearnedModMoveThisOnly()).toBe(false);
  });

  it("moves only this repeat, with no series ask, when Mod is held", async () => {
    const { button, cachedStart } = setup({ recurring: true });

    pointer(button, "pointerdown", 10, 44, { metaKey: true });
    pointer(window, "pointermove", 30, 44, { metaKey: true });
    pointer(window, "pointerup", 30, 44, { metaKey: true });
    await settleAsync();

    expect(cachedStart()).toBe("2026-05-07");
    expect(
      useRecurrenceScopeOpportunityStore.getState().opportunity,
    ).toBeNull();
    expect(hasLearnedModMoveThisOnly()).toBe(true);
  });

  it("counts Mod pressed during the drag, not only at pickup", async () => {
    const { button } = setup({ recurring: true });

    pointer(button, "pointerdown", 10, 45);
    pointer(window, "pointermove", 30, 45);
    pointer(window, "pointerup", 30, 45, { metaKey: true });
    await settleAsync();

    expect(
      useRecurrenceScopeOpportunityStore.getState().opportunity,
    ).toBeNull();
  });

  it("colors the move preview with the dragged event", () => {
    const { button, hook } = setup();

    pointer(button, "pointerdown", 10, 46);
    pointer(window, "pointermove", 30, 46);

    expect(hook.result.current.preview?.event._id).toBe(EVENT_ID);
  });

  it("does not render again while the mouse moves", () => {
    const { button, hook } = setup();

    pointer(button, "pointerdown", 10, 47);
    pointer(window, "pointermove", 30, 47);
    const atPickup = hook.result.current;
    for (let x = 31; x < 60; x++) pointer(window, "pointermove", x, 47);

    expect(hook.result.current).toBe(atPickup);
  });

  it("shows a grab cursor on the page only while a move is live", async () => {
    const { button } = setup();
    const cursor = () =>
      document.documentElement.getAttribute("data-grid-pointer-cursor");

    pointer(button, "pointerdown", 10, 5);
    expect(cursor()).toBeNull();
    pointer(window, "pointermove", 30, 5);
    expect(cursor()).toBe("grabbing");
    pointer(window, "pointerup", 30, 5);
    await settleAsync();
    expect(cursor()).toBeNull();
  });

  it("cancels an active drag on Escape without mutating and drops its listeners", async () => {
    const listeners = trackWindowListeners();
    const { button, hook, cachedStart } = setup();

    pointer(button, "pointerdown", 0, 7);
    pointer(window, "pointermove", 20, 7);
    expect(listeners.count()).toBe(3);
    act(() => hook.result.current.cancelActiveDrag());
    expect(listeners.count()).toBe(0);
    pointer(window, "pointerup", 20, 7);
    await settleAsync();

    expect(cachedStart()).toBe("2026-05-05");
    expect(hook.result.current.isDragging).toBe(false);
    listeners.restore();
  });

  it("cancels a press that has not passed the threshold, so later movement does not drag", async () => {
    const listeners = trackWindowListeners();
    const { button, hook, cachedStart } = setup();

    pointer(button, "pointerdown", 0, 8);
    expect(listeners.count()).toBe(3);
    act(() => hook.result.current.cancelActiveDrag());
    expect(listeners.count()).toBe(0);
    pointer(window, "pointermove", 40, 8);
    pointer(window, "pointerup", 40, 8);
    await settleAsync();

    expect(hook.result.current.isDragging).toBe(false);
    expect(cachedStart()).toBe("2026-05-05");
    listeners.restore();
  });

  it("drops window listeners when pointercancel ends the gesture", () => {
    const listeners = trackWindowListeners();
    const { button, hook } = setup();

    pointer(button, "pointerdown", 0, 9);
    pointer(window, "pointermove", 30, 9);
    expect(listeners.count()).toBe(3);
    pointer(window, "pointercancel", 30, 9);

    expect(listeners.count()).toBe(0);
    expect(hook.result.current.isDragging).toBe(false);
    listeners.restore();
  });

  it("drops window listeners when the hook unmounts mid-drag", () => {
    const listeners = trackWindowListeners();
    const { button, hook } = setup();

    pointer(button, "pointerdown", 0, 10);
    pointer(window, "pointermove", 30, 10);
    expect(listeners.count()).toBe(3);
    hook.unmount();

    expect(listeners.count()).toBe(0);
    listeners.restore();
  });

  it("does not start a drag when disabled", () => {
    const listeners = trackWindowListeners();
    const { button, hook } = setup({ enabled: false });

    pointer(button, "pointerdown", 0, 11);
    expect(listeners.count()).toBe(0);
    pointer(window, "pointermove", 30, 11);

    expect(hook.result.current.isDragging).toBe(false);
    listeners.restore();
  });

  it("swallows only the click a drag leaves behind", async () => {
    const { button } = setup();
    const onClick = countClicks(button);

    pointer(button, "pointerdown", 0, 3);
    pointer(window, "pointermove", 20, 3);
    pointer(window, "pointerup", 0, 3);
    await settleAsync();

    click(button);
    expect(onClick).toHaveBeenCalledTimes(0);
    click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("suppresses the click that follows an Escape cancel before the threshold", () => {
    const { button, hook } = setup();
    const onClick = countClicks(button);

    pointer(button, "pointerdown", 0, 12);
    expect(hook.result.current.isPointerSession).toBe(true);
    act(() => hook.result.current.cancelActiveDrag());
    expect(hook.result.current.isPointerSession).toBe(false);
    pointer(window, "pointerup", 2, 12);

    click(button);
    expect(onClick).toHaveBeenCalledTimes(0);
  });

  it("does not swallow the next click when a cancelled drag never produced a click", async () => {
    const { button, hook, cachedStart } = setup();

    pointer(button, "pointerdown", 0, 13);
    pointer(window, "pointermove", 30, 13);
    act(() => hook.result.current.cancelActiveDrag());
    // Pointer released outside the chip: no click follows.
    pointer(window, "pointerup", 30, 13);
    await settleAsync();
    expect(cachedStart()).toBe("2026-05-05");
    const onClick = countClicks(button);

    // A later plain press and click on the same event must still open it.
    pointer(button, "pointerdown", 0, 14);
    pointer(window, "pointerup", 0, 14);
    click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("drops window listeners and clears drag state when disabled mid-drag", () => {
    const listeners = trackWindowListeners();
    const { button, hook, setEnabled, targetCell } = setup();

    pointer(button, "pointerdown", 0, 15);
    pointer(window, "pointermove", 30, 15);
    expect(listeners.count()).toBe(3);
    expect(hook.result.current.isDragging).toBe(true);
    expect(targetCell).toHaveAttribute(MONTH_DROP_DAY_ATTRIBUTE);

    setEnabled(false);
    expect(listeners.count()).toBe(0);
    expect(hook.result.current.isDragging).toBe(false);
    expect(hook.result.current.isPointerSession).toBe(false);
    expect(hook.result.current.preview).toBeNull();
    expect(targetCell).not.toHaveAttribute(MONTH_DROP_DAY_ATTRIBUTE);

    setEnabled(true);
    pointer(window, "pointermove", 60, 15);
    expect(hook.result.current.isDragging).toBe(false);
    listeners.restore();
  });
});
