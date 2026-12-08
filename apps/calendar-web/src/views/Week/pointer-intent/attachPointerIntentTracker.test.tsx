import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import * as posthogBootstrap from "@web/auth/posthog/posthog.bootstrap";
import * as trackModule from "@web/auth/posthog/track";
import {
  ID_ALLDAY_COLUMNS,
  ID_GRID_ALLDAY_ROW,
  ID_GRID_COLUMNS_TIMED,
  ID_GRID_MAIN,
} from "@web/common/constants/web.constants";
import {
  createGridEventDraft,
  timedGridSchedule,
} from "@web/events/grid-event-draft.adapter";
import {
  draftActions,
  initialDraftState,
  useDraftStore,
} from "@web/events/stores/draft.store";
import {
  DAY_INTERACTION_EVENT_ID_ATTRIBUTE,
  WEEK_INTERACTION_EVENT_ID_ATTRIBUTE,
} from "@web/grid/interaction/view-event-registry";
import { POINTER_EVENT_JUMP_REQUEST } from "@web/shortcuts/keyboard-only/pointer-grid-bridge";
import {
  resetPointerHintPersistenceForTests,
  writeEventJumpCoachLearned,
} from "@web/shortcuts/keyboard-only/pointer-hint.storage";
import {
  initialPointerHintState,
  pointerHintActions,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import {
  initialPageJumpHintState,
  selectPageJumpHintsVisible,
  usePageJumpHintStore,
} from "@web/shortcuts/page-jump/page-jump.store";
import {
  eventJumpActions,
  initialEventJumpState,
  useEventJumpStore,
} from "@web/shortcuts/shift-hint/event-jump.store";
import { writeShortcutUsageProfile } from "@web/shortcuts/tips/shortcut-personalization.storage";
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

function mountHoverHuntButtons() {
  const first = document.createElement("button");
  first.id = "hover-hunt-one";
  const second = document.createElement("button");
  second.id = "hover-hunt-two";
  const third = document.createElement("button");
  third.id = "hover-hunt-three";
  document.body.append(first, second, third);

  let target: Element | null = null;
  document.elementFromPoint = (() =>
    target) as typeof document.elementFromPoint;

  const hoverOver = (element: HTMLElement) => {
    target = element;
    fireEvent.pointerMove(document, {
      clientX: 8,
      clientY: 8,
      pointerId: 2,
      pointerType: "mouse",
    });
  };

  return { hoverOver, first, second, third };
}

const waitHoverSample = () => new Promise((r) => setTimeout(r, 110));

function mountGridDom() {
  document.body.innerHTML = `
    <div id="${ID_GRID_MAIN}" style="height: 1440px; overflow: auto">
      <div id="${ID_GRID_COLUMNS_TIMED}">
        <div data-grid-date="2026-09-29" style="width: 200px; height: 1440px"></div>
      </div>
    </div>
  `;
  const grid = document.getElementById(ID_GRID_MAIN)!;
  Object.defineProperty(grid, "scrollHeight", {
    value: 1440,
    configurable: true,
  });
  grid.scrollTop = 720;
}

describe("attachPointerIntentTracker", () => {
  let detach: () => void;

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
    detach = attachPointerIntentTracker();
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

  describe("event jump coach", () => {
    let card: HTMLDivElement;
    const labelClickedCard = () =>
      eventJumpActions.setPointerHint({ eventId: "evt-card", key: "t2" });

    beforeEach(() => {
      card = document.createElement("div");
      card.setAttribute(WEEK_INTERACTION_EVENT_ID_ATTRIBUTE, "evt-card");
      document.body.appendChild(card);
      // Stands in for the jump hook, which labels the clicked card.
      document.addEventListener(POINTER_EVENT_JUMP_REQUEST, labelClickedCard);
    });

    afterEach(() => {
      document.removeEventListener(
        POINTER_EVENT_JUMP_REQUEST,
        labelClickedCard,
      );
    });

    const clickCard = async () => {
      const user = userEvent.setup();
      await user.pointer({ keys: "[MouseLeft>]", target: card });
      await user.pointer({ keys: "[/MouseLeft]", target: card });
    };

    it("coaches on every card click until learned", async () => {
      await clickCard();
      expect(usePointerHintStore.getState().latestAttempt?.coach).toBe(true);

      pointerHintActions.hide();
      await clickCard();
      const state = usePointerHintStore.getState();
      expect(state.isVisible).toBe(true);
      expect(state.latestAttempt?.coach).toBe(true);
    });

    it("falls back to the Enter pill once learned", async () => {
      writeEventJumpCoachLearned();
      await clickCard();
      const attempt = usePointerHintStore.getState().latestAttempt;
      expect(attempt?.coach).toBeUndefined();
      expect(attempt?.shortcutKey).toEqual(["Enter"]);
    });

    it("lets an empty slot click replace the coach", async () => {
      await clickCard();
      const user = userEvent.setup();
      const column = document.getElementById(ID_GRID_COLUMNS_TIMED)!
        .firstElementChild as HTMLElement;
      await user.pointer({
        keys: "[MouseLeft>]",
        target: column,
        coords: { clientY: 720 },
      });
      const state = usePointerHintStore.getState();
      expect(state.isVisible).toBe(true);
      expect(state.latestAttempt?.coach).toBeUndefined();
    });

    it("respects muted tips", async () => {
      setTipsMuted(true);
      await clickCard();
      expect(usePointerHintStore.getState().isVisible).toBe(false);
    });
  });

  it("pulses the card-click hint and requests event jump on pointerup", async () => {
    const user = userEvent.setup();
    const card = document.createElement("div");
    card.setAttribute(WEEK_INTERACTION_EVENT_ID_ATTRIBUTE, "evt-card");
    document.body.appendChild(card);

    const jumpHandler = mock();
    document.addEventListener(POINTER_EVENT_JUMP_REQUEST, jumpHandler);

    await user.pointer({ keys: "[MouseLeft>]", target: card });
    await user.pointer({ keys: "[/MouseLeft]", target: card });

    const attempt = usePointerHintStore.getState().latestAttempt;
    expect(attempt?.source).toBe("pointer");
    expect(attempt?.shortcutKey).toEqual(["Enter"]);
    expect(jumpHandler).toHaveBeenCalledTimes(1);
  });

  it("teaches opening, not creating, when a day view event card is clicked", async () => {
    const user = userEvent.setup();
    const card = document.createElement("div");
    card.setAttribute(DAY_INTERACTION_EVENT_ID_ATTRIBUTE, "evt-day-card");
    document.getElementById(ID_GRID_MAIN)?.appendChild(card);

    const jumpHandler = mock();
    document.addEventListener(POINTER_EVENT_JUMP_REQUEST, jumpHandler);

    await user.pointer({ keys: "[MouseLeft>]", target: card });
    await user.pointer({ keys: "[/MouseLeft]", target: card });

    const attempt = usePointerHintStore.getState().latestAttempt;
    expect(attempt?.shortcutKey).toEqual(["Enter"]);
    expect(attempt?.message).toContain("to open");
    expect(jumpHandler).toHaveBeenCalledTimes(1);
  });

  it("shows drag teaching after 8px move and skips card-click on release", () => {
    const card = document.createElement("div");
    card.setAttribute(WEEK_INTERACTION_EVENT_ID_ATTRIBUTE, "evt-drag");
    document.body.appendChild(card);

    fireEvent.pointerDown(card, {
      clientX: 0,
      clientY: 0,
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
    });
    fireEvent.pointerMove(document, {
      clientX: 12,
      clientY: 0,
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
    });
    fireEvent.pointerUp(document, {
      clientX: 12,
      clientY: 0,
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
    });

    const attempt = usePointerHintStore.getState().latestAttempt;
    expect(attempt?.shortcutKey).toEqual(["Shift", "ArrowDown"]);
    expect(capture).toHaveBeenCalledWith(
      "pointer_intent_detected",
      expect.objectContaining({ intent: "card-drag" }),
    );
    expect(
      capture.mock.calls.some(
        ([event, props]) =>
          event === "pointer_intent_detected" &&
          (props as { intent?: string }).intent === "card-click",
      ),
    ).toBe(false);
  });

  it("pulses allday-click with Shift+C on an empty all-day column", async () => {
    const user = userEvent.setup();
    document.body.innerHTML = `
      <section id="${ID_GRID_ALLDAY_ROW}">
        <div id="${ID_ALLDAY_COLUMNS}">
          <div data-grid-date="2026-09-29" style="width: 200px; height: 40px"></div>
        </div>
      </section>
    `;
    const column = document.getElementById(ID_ALLDAY_COLUMNS)!
      .firstElementChild as HTMLElement;

    await user.pointer({ keys: "[MouseLeft>]", target: column });
    await user.pointer({ keys: "[/MouseLeft]", target: column });

    const attempt = usePointerHintStore.getState().latestAttempt;
    // Week view teaches the mouse-free path: pick the day, then create.
    expect(attempt?.keys).toEqual([
      ["Shift", "T"],
      ["Shift", "C"],
    ]);
    expect(attempt?.message).toBe(
      "Press {0} to pick Tuesday, then {1} for an all-day event.",
    );
    expect(attempt?.tone).toBe("soft");
    expect(capture).toHaveBeenCalledWith(
      "pointer_intent_detected",
      expect.objectContaining({ intent: "allday-click" }),
    );
  });

  it("does not treat the all-day row toggle as an empty all-day click", async () => {
    const user = userEvent.setup();
    document.body.innerHTML = `
      <section id="${ID_GRID_ALLDAY_ROW}">
        <div id="${ID_ALLDAY_COLUMNS}">
          <div data-grid-date="2026-09-29" style="width: 200px; height: 40px">
            <button data-allday-row-control type="button">+2 more</button>
          </div>
        </div>
      </section>
    `;
    const button = screen.getByRole("button", { name: "+2 more" });

    await user.pointer({ keys: "[MouseLeft>]", target: button });
    await user.pointer({ keys: "[/MouseLeft]", target: button });

    expect(usePointerHintStore.getState().latestAttempt).toBeNull();
  });

  it("shows the keyboard-create hint on an intentional empty timed-grid click (do not remove)", async () => {
    const user = userEvent.setup();
    const column = document.getElementById(ID_GRID_COLUMNS_TIMED)!
      .firstElementChild as HTMLElement;

    await user.pointer({
      keys: "[MouseLeft>]",
      target: column,
      coords: { clientY: 720 },
    });

    const attempt = usePointerHintStore.getState().latestAttempt;
    const timeKey = attempt?.message?.match(/^Type (\S+) to create at /)?.[1];
    expect(timeKey).toBeDefined();
    if (!timeKey) return;
    expect(attempt?.shortcutKey).toEqual([timeKey]);
    expect(attempt?.message).toMatch(/^Type \d{1,4}[ap]? to create at /);
    expect(
      track.mock.calls.some(
        ([event]) => event === "empty_grid_click_hint_shown",
      ),
    ).toBe(true);
  });

  it("pulses grid-scroll only after three wheel gestures", async () => {
    const user = userEvent.setup();
    const grid = document.getElementById(ID_GRID_MAIN)!;

    const wheel = async () => {
      await user.pointer({ target: grid, coords: { clientY: 10 } });
      grid.dispatchEvent(
        new WheelEvent("wheel", {
          deltaY: 40,
          deltaX: 0,
          bubbles: true,
        }),
      );
    };

    await wheel();
    await new Promise((r) => setTimeout(r, 200));
    await wheel();
    await new Promise((r) => setTimeout(r, 200));
    expect(usePointerHintStore.getState().pulse).toBe(0);

    await wheel();
    expect(usePointerHintStore.getState().pulse).toBe(1);
    expect(
      capture.mock.calls.some(
        ([event, props]) =>
          event === "pointer_intent_detected" &&
          (props as { intent?: string }).intent === "grid-scroll",
      ),
    ).toBe(true);
  });

  it("detects card clicks at Explorer without pulsing a hint", async () => {
    writeShortcutUsageProfile({
      version: 2,
      actions: {},
      shortcuts: {
        "edit-open": { invocations: 1, recentImpressions: 0 },
        "create-timed": { invocations: 1, recentImpressions: 0 },
        "nav-previous": { invocations: 1, recentImpressions: 0 },
        "nav-next": { invocations: 1, recentImpressions: 0 },
      },
    });
    const user = userEvent.setup();
    const card = document.createElement("div");
    card.setAttribute(WEEK_INTERACTION_EVENT_ID_ATTRIBUTE, "evt-explorer");
    document.body.appendChild(card);

    await user.pointer({ keys: "[MouseLeft>]", target: card });
    await user.pointer({ keys: "[/MouseLeft]", target: card });

    expect(capture).toHaveBeenCalledWith(
      "pointer_intent_detected",
      expect.objectContaining({ intent: "card-click" }),
    );
    expect(usePointerHintStore.getState().pulse).toBe(0);
    expect(
      track.mock.calls.some(([event]) => event === "pointer_hint_shown"),
    ).toBe(false);
  });

  it("pulses slot-click at Explorer on every empty timed-grid click", async () => {
    writeShortcutUsageProfile({
      version: 2,
      actions: {},
      shortcuts: {
        "edit-open": { invocations: 1, recentImpressions: 0 },
        "create-timed": { invocations: 10, recentImpressions: 0 },
        "create-typed-time": { invocations: 10, recentImpressions: 0 },
        "nav-previous": { invocations: 1, recentImpressions: 0 },
        "nav-next": { invocations: 1, recentImpressions: 0 },
      },
    });
    const user = userEvent.setup();
    const column = document.getElementById(ID_GRID_COLUMNS_TIMED)!
      .firstElementChild as HTMLElement;

    for (let click = 0; click < 4; click += 1) {
      usePointerHintStore.setState(initialPointerHintState, true);
      await user.pointer({
        keys: "[MouseLeft>]",
        target: column,
        coords: { clientY: 720 },
      });
      expect(usePointerHintStore.getState().pulse).toBe(1);
      expect(
        track.mock.calls.some(([event]) => event === "pointer_hint_shown"),
      ).toBe(true);
    }
  });

  it("records pointer_intent_detected when muted but not pointer_hint_shown", async () => {
    setTipsMuted(true);
    const user = userEvent.setup();
    const column = document.getElementById(ID_GRID_COLUMNS_TIMED)!
      .firstElementChild as HTMLElement;

    await user.pointer({
      keys: "[MouseLeft>]",
      target: column,
      coords: { clientY: 720 },
    });

    expect(capture).toHaveBeenCalledWith(
      "pointer_intent_detected",
      expect.objectContaining({ intent: "slot-click" }),
    );
    expect(
      track.mock.calls.some(([event]) => event === "pointer_hint_shown"),
    ).toBe(false);
    expect(usePointerHintStore.getState().pulse).toBe(0);
  });

  it("detects hover-hunt at Explorer without pulsing or chip demo", async () => {
    writeShortcutUsageProfile({
      version: 2,
      actions: {},
      shortcuts: {
        "edit-open": { invocations: 1, recentImpressions: 0 },
        "create-timed": { invocations: 1, recentImpressions: 0 },
        "nav-previous": { invocations: 1, recentImpressions: 0 },
        "nav-next": { invocations: 1, recentImpressions: 0 },
      },
    });
    const { hoverOver, first, second, third } = mountHoverHuntButtons();

    hoverOver(first);
    await waitHoverSample();
    hoverOver(second);
    await waitHoverSample();
    hoverOver(third);

    expect(capture).toHaveBeenCalledWith(
      "pointer_intent_detected",
      expect.objectContaining({ intent: "hover-hunt" }),
    );
    expect(usePointerHintStore.getState().pulse).toBe(0);
    expect(selectPageJumpHintsVisible(usePageJumpHintStore.getState())).toBe(
      false,
    );
    expect(
      track.mock.calls.some(([event]) => event === "pointer_hint_shown"),
    ).toBe(false);
  });

  it("reveals page-jump hints after hovering three distinct controls", async () => {
    const { hoverOver, first, second, third } = mountHoverHuntButtons();

    hoverOver(first);
    await waitHoverSample();
    hoverOver(second);
    await waitHoverSample();
    hoverOver(third);

    expect(usePointerHintStore.getState().pulse).toBe(1);
    expect(usePointerHintStore.getState().latestAttempt?.message).toMatch(
      /^Hold (Cmd|Ctrl) to see where you can jump\.$/,
    );
    expect(selectPageJumpHintsVisible(usePageJumpHintStore.getState())).toBe(
      true,
    );
    expect(
      capture.mock.calls.some(
        ([event, props]) =>
          event === "pointer_intent_detected" &&
          (props as { intent?: string }).intent === "hover-hunt",
      ),
    ).toBe(true);
  });

  it("cancels hover-hunt when the user clicks inside the window", async () => {
    const { hoverOver, first, second, third } = mountHoverHuntButtons();

    hoverOver(first);
    await waitHoverSample();
    hoverOver(second);
    fireEvent.pointerDown(third, { button: 0, pointerId: 3 });
    await waitHoverSample();
    hoverOver(third);

    expect(usePointerHintStore.getState().pulse).toBe(0);
    expect(
      capture.mock.calls.some(
        ([event, props]) =>
          event === "pointer_intent_detected" &&
          (props as { intent?: string }).intent === "hover-hunt",
      ),
    ).toBe(false);
  });

  it("does not fire hover-hunt with only two distinct targets", async () => {
    const { hoverOver, first, second } = mountHoverHuntButtons();

    hoverOver(first);
    await waitHoverSample();
    hoverOver(second);
    await waitHoverSample();
    hoverOver(first);

    expect(usePointerHintStore.getState().pulse).toBe(0);
  });

  it("pulses hover-hunt without page-jump chips while the event form is open", async () => {
    draftActions.startGridDraft({
      activity: "gridClick",
      draft: createGridEventDraft(
        timedGridSchedule(
          new Date("2026-05-20T10:00:00"),
          new Date("2026-05-20T11:00:00"),
        ),
      ),
    });

    const { hoverOver, first, second, third } = mountHoverHuntButtons();

    hoverOver(first);
    await waitHoverSample();
    hoverOver(second);
    await waitHoverSample();
    hoverOver(third);

    expect(usePointerHintStore.getState().pulse).toBe(1);
    expect(selectPageJumpHintsVisible(usePageJumpHintStore.getState())).toBe(
      false,
    );
  });
});
