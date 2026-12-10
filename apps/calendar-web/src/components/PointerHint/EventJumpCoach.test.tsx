import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PointerHint } from "@web/components/PointerHint/PointerHint";
import { type GridEventDraft } from "@web/events/event-draft.types";
import {
  initialDraftState,
  useDraftStore,
} from "@web/events/stores/draft.store";
import {
  readEventJumpCoachLearned,
  resetPointerHintPersistenceForTests,
} from "@web/shortcuts/keyboard-only/pointer-hint.storage";
import {
  initialPointerHintState,
  pointerHintActions,
  resetPointerHintTimerForTests,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import {
  eventJumpActions,
  initialEventJumpState,
  useEventJumpStore,
} from "@web/shortcuts/shift-hint/event-jump.store";
import { afterEach, beforeEach, describe, expect, it, jest } from "bun:test";

const EVENT_ID = "evt-devotion";

const resetAll = () => {
  resetPointerHintPersistenceForTests();
  resetPointerHintTimerForTests();
  usePointerHintStore.setState(initialPointerHintState, true);
  useEventJumpStore.setState(initialEventJumpState, true);
  useDraftStore.setState(initialDraftState, true);
};

const showCoachFor = (label: string) => {
  eventJumpActions.setPointerHint({ eventId: EVENT_ID, key: label });
  pointerHintActions.showEventJumpCoach();
};

const openFormFor = (eventId: string) =>
  act(() => {
    useDraftStore.setState({
      gridDraft: { kind: "edit", source: { id: eventId } } as GridEventDraft,
      status: {
        activity: "keyboardEdit",
        isDrafting: true,
        isFormOpen: true,
      },
    });
  });

describe("EventJumpCoach", () => {
  beforeEach(resetAll);
  afterEach(() => {
    jest.useRealTimers();
    act(resetAll);
  });

  it("teaches the clicked event's label, then Enter, plus f and Esc", () => {
    showCoachFor("t2");
    render(<PointerHint />);

    const hint = screen.getByRole("status");
    expect(hint).toHaveTextContent("Type t 2, then Enter, to open it.");
    expect(hint).toHaveTextContent(
      "press f to show every event's jump key and Escape to hide them",
    );
  });

  it("stays up past the regular pill timeout", () => {
    jest.useFakeTimers();
    showCoachFor("t2");
    render(<PointerHint />);

    act(() => jest.advanceTimersByTime(5000));
    expect(screen.getByRole("status")).toHaveTextContent("Type t 2");
  });

  it("tracks progress through the label and restarts on a wrong key", async () => {
    const user = userEvent.setup();
    showCoachFor("t2");
    render(<PointerHint />);

    await user.keyboard("t");
    expect(screen.getByRole("status")).toHaveTextContent("Next: 2.");

    await user.keyboard("2");
    expect(screen.getByRole("status")).toHaveTextContent("Next: Enter.");

    await user.keyboard("w");
    expect(screen.getByRole("status")).not.toHaveTextContent("Next:");
  });

  it("celebrates once the typed label opens the event, then retires", async () => {
    const user = userEvent.setup();
    showCoachFor("t2");
    render(<PointerHint />);

    await user.keyboard("t2");
    openFormFor(EVENT_ID);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Nice. That's the keyboard way.",
    );
    expect(readEventJumpCoachLearned()).toBe(true);
  });

  it("hides without celebrating when Enter opens it before the label is typed", () => {
    showCoachFor("t2");
    render(<PointerHint />);

    openFormFor(EVENT_ID);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(readEventJumpCoachLearned()).toBe(false);
  });

  it("hides when jump mode turns off", () => {
    showCoachFor("t2");
    render(<PointerHint />);

    act(() => eventJumpActions.setActive(false));

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
