import { fireEvent, screen } from "@testing-library/react";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import * as posthogBootstrap from "@web/auth/posthog/posthog.bootstrap";
import * as trackModule from "@web/auth/posthog/track";
import {
  DATA_TIMED_GRID_ROW,
  ID_ALLDAY_COLUMNS,
  ID_GRID_ALLDAY_ROW,
  ID_GRID_COLUMNS_TIMED,
  ID_GRID_MAIN,
} from "@web/common/constants/web.constants";
import {
  initialDraftState,
  useDraftStore,
} from "@web/events/stores/draft.store";
import { WEEK_INTERACTION_EVENT_ID_ATTRIBUTE } from "@web/grid/interaction/view-event-registry";
import { resetPointerHintPersistenceForTests } from "@web/shortcuts/keyboard-only/pointer-hint.storage";
import {
  initialPointerHintState,
  pointerHintActions,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import {
  initialPageJumpHintState,
  usePageJumpHintStore,
} from "@web/shortcuts/page-jump/page-jump.store";
import {
  initialEventJumpState,
  useEventJumpStore,
} from "@web/shortcuts/shift-hint/event-jump.store";
import { setTipsMuted } from "@web/shortcuts/tips/shortcut-tips-muted.store";
import { attachPointerIntentTracker } from "@web/views/Week/pointer-intent/attachPointerIntentTracker";
import { resetEmptyGridClickHintTelemetryForTests } from "@web/views/Week/pointer-intent/empty-grid-click-hint.telemetry";
import { resetPageJumpChipDemoForTests } from "@web/views/Week/pointer-intent/pointer-intent.actions";
import { resetPointerIntentSessionForTests } from "@web/views/Week/pointer-intent/pointer-intent.session";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const track = mock();
const capture = mock();

mockModuleForFile("@web/auth/posthog/track", trackModule, { track });
mockModuleForFile("@web/auth/posthog/posthog.bootstrap", posthogBootstrap, {
  getPosthogClient: () => ({ capture }),
});

function mountGridDom() {
  document.body.innerHTML = `
    <div id="${ID_GRID_MAIN}" role="region" aria-label="Timed events">
      <div id="${ID_GRID_COLUMNS_TIMED}">
        <div role="region" aria-label="Fixture grid column" data-grid-date="2026-09-29" data-grid-column-key="fixture"></div>
      </div>
      <div role="region" aria-label="Fixture timed row" ${DATA_TIMED_GRID_ROW}="true"></div>
      <button ${WEEK_INTERACTION_EVENT_ID_ATTRIBUTE}="evt-card">Existing event</button>
    </div>
    <div id="${ID_GRID_ALLDAY_ROW}" role="region" aria-label="All-day events">
      <div id="${ID_ALLDAY_COLUMNS}">
        <div role="region" aria-label="Fixture grid column" data-grid-date="2026-09-29" data-grid-column-key="fixture"></div>
      </div>
      <button data-allday-row-control>Toggle all-day row</button>
    </div>
  `;
  for (const element of screen.getAllByRole("region", {
    name: "Fixture grid column",
  })) {
    element.getBoundingClientRect = () => new DOMRect(24, 0, 200, 60);
  }
  screen.getByRole("region", {
    name: "Fixture timed row",
  }).getBoundingClientRect = () => new DOMRect(24, 0, 200, 60);
}

describe("attachPointerIntentTracker", () => {
  let detach: () => void;
  const createAt = mock(() => true);

  beforeEach(() => {
    track.mockClear();
    capture.mockClear();
    resetPointerIntentSessionForTests();
    resetEmptyGridClickHintTelemetryForTests();
    resetPageJumpChipDemoForTests();
    setTipsMuted(false);
    usePointerHintStore.setState(initialPointerHintState, true);
    usePageJumpHintStore.setState(initialPageJumpHintState, true);
    useDraftStore.setState(initialDraftState, true);
    useEventJumpStore.setState(initialEventJumpState, true);
    resetPointerHintPersistenceForTests();
    mountGridDom();
    createAt.mockClear();
    detach = attachPointerIntentTracker(createAt);
  });

  afterEach(() => {
    detach();
    document.body.innerHTML = "";
    resetPointerIntentSessionForTests();
    resetEmptyGridClickHintTelemetryForTests();
    resetPageJumpChipDemoForTests();
    usePointerHintStore.setState(initialPointerHintState, true);
    usePageJumpHintStore.setState(initialPageJumpHintState, true);
    useDraftStore.setState(initialDraftState, true);
    useEventJumpStore.setState(initialEventJumpState, true);
    resetPointerHintPersistenceForTests();
  });

  const clickGrid = (
    target: Element,
    { x = 50, y = 30, move = false, cancel = false, detail = 1 } = {},
  ) => {
    fireEvent.pointerDown(target, {
      button: 0,
      clientX: x,
      clientY: y,
      isPrimary: true,
    });
    if (move) fireEvent.pointerMove(target, { clientX: x + 30, clientY: y });
    if (cancel) fireEvent.pointerCancel(target);
    fireEvent.click(target, { clientX: x, clientY: y, detail });
  };

  it("creates on a completed timed click and teaches that time", () => {
    const slot = screen.getByRole("region", { name: "Timed events" });
    fireEvent.pointerDown(slot, {
      button: 0,
      clientX: 50,
      clientY: 30,
      isPrimary: true,
    });
    expect(createAt).not.toHaveBeenCalled();
    fireEvent.click(slot, { clientX: 50, clientY: 30, detail: 1 });
    expect(createAt).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "timed-slot",
        columnKey: "fixture",
        intent: expect.objectContaining({
          date: "2026-09-29",
          timeLabel: expect.any(String),
        }),
      }),
    );
    expect(usePointerHintStore.getState().latestAttempt?.message).toContain(
      "Type",
    );
  });

  it("creates on the clicked all-day column but not its toggle", () => {
    clickGrid(screen.getByRole("region", { name: "All-day events" }));
    expect(createAt).toHaveBeenCalledWith({
      kind: "allday-slot",
      date: "2026-09-29",
      columnKey: "fixture",
    });
    clickGrid(screen.getByRole("button", { name: "Toggle all-day row" }));
    expect(createAt).toHaveBeenCalledTimes(1);
  });

  it("ignores scrolling drags, pointer cancellation, gutter clicks, and keyboard click events", () => {
    const slot = screen.getByRole("region", { name: "Timed events" });
    clickGrid(slot, { move: true });
    clickGrid(slot, { cancel: true });
    clickGrid(slot, { x: 11 });
    clickGrid(slot, { detail: 0 });
    expect(createAt).not.toHaveBeenCalled();
    expect(usePointerHintStore.getState().latestAttempt).toBeNull();
  });

  it("leaves event card actions to the cards themselves", () => {
    clickGrid(screen.getByRole("button", { name: "Existing event" }));
    expect(createAt).not.toHaveBeenCalled();
  });

  it("does not teach a click that did not create a draft", () => {
    createAt.mockReturnValueOnce(false);
    clickGrid(screen.getByRole("region", { name: "Timed events" }));
    expect(createAt).toHaveBeenCalledTimes(1);
    expect(usePointerHintStore.getState().latestAttempt).toBeNull();
  });

  it("creates without hints when muted", () => {
    setTipsMuted(true);
    clickGrid(screen.getByRole("region", { name: "Timed events" }));
    expect(createAt).toHaveBeenCalledTimes(1);
    expect(usePointerHintStore.getState().latestAttempt).toBeNull();
  });

  it("does not teach when the user scrolls or explores without clicking", () => {
    const grid = screen.getByRole("region", { name: "Timed events" });
    fireEvent.wheel(grid, { deltaY: 120 });
    fireEvent.pointerMove(grid, { clientX: 40, clientY: 80 });
    expect(createAt).not.toHaveBeenCalled();
    expect(usePointerHintStore.getState().latestAttempt).toBeNull();
  });

  it("does not repeat the same slot hint this session", () => {
    const slot = screen.getByRole("region", { name: "Timed events" });
    clickGrid(slot);
    pointerHintActions.hide();
    clickGrid(slot);
    expect(createAt).toHaveBeenCalledTimes(2);
    expect(
      track.mock.calls.filter(([name]) => name === "pointer_hint_shown"),
    ).toHaveLength(1);
  });
});
