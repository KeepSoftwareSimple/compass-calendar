import { render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventIdSchema } from "@core/types/domain-primitives";
import { ID_SIDEBAR } from "@web/common/constants/web.constants";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import {
  allDayGridSchedule,
  createGridEventDraft,
} from "@web/events/grid-event-draft.adapter";
import {
  draftActions,
  initialDraftState,
  useDraftStore,
} from "@web/events/stores/draft.store";
import { getWeekInteractionTargetAttributes } from "@web/grid/interaction/view-event-registry";
import {
  clearFloatingLayerReasons,
  setFloatingLayerReason,
} from "@web/shortcuts/floating-layer";
import { useDiscardDraftOnOutsideClick } from "@web/views/Forms/hooks/useDiscardDraftOnOutsideClick";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const draftId = EventIdSchema.parse(createObjectIdString());

const startClickDraft = () =>
  draftActions.startGridDraft({
    activity: "gridClick",
    draft: createGridEventDraft(
      allDayGridSchedule("2026-12-21", "2026-12-22"),
      draftId,
    ),
  });

function Surface({ onGridClick }: { onGridClick: () => void }) {
  return (
    <div>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: test stand-in for the pointer-only grid. */}
      <section aria-label="Grid" onClick={onGridClick}>
        Empty slot
        {/* biome-ignore lint/a11y/useSemanticElements: mirrors the grid's draft card. */}
        <div
          {...getWeekInteractionTargetAttributes({
            eventId: draftId,
            eventType: "all-day",
          })}
          role="button"
          tabIndex={0}
        >
          New event
        </div>
      </section>
      <aside id={ID_SIDEBAR}>
        <form aria-label="Event details">
          <input aria-label="Title" />
        </form>
        <button type="button">More tips</button>
      </aside>
      <button type="button">Next week</button>
    </div>
  );
}

describe("useDiscardDraftOnOutsideClick", () => {
  beforeEach(() => {
    useDraftStore.setState(initialDraftState, true);
    clearFloatingLayerReasons();
  });

  afterEach(() => {
    useDraftStore.setState(initialDraftState, true);
    clearFloatingLayerReasons();
  });

  const setup = () => {
    const onGridClick = mock(() => {});
    renderHook(() => useDiscardDraftOnOutsideClick());
    render(<Surface onGridClick={onGridClick} />);
    return { onGridClick, user: userEvent.setup() };
  };

  it("discards a new draft on a click on empty space, and that click does nothing else", async () => {
    const { onGridClick, user } = setup();
    startClickDraft();

    await user.click(screen.getByText("Empty slot"));

    expect(useDraftStore.getState().gridDraft).toBeNull();
    expect(onGridClick).not.toHaveBeenCalled();
  });

  it("discards the draft and still runs a clicked control", async () => {
    const { user } = setup();
    const onNext = mock(() => {});
    screen
      .getByRole("button", { name: "Next week" })
      .addEventListener("click", onNext);
    startClickDraft();

    await user.click(screen.getByRole("button", { name: "Next week" }));

    expect(useDraftStore.getState().gridDraft).toBeNull();
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("keeps the draft on clicks in its sidebar form, its tips, or the draft itself", async () => {
    const { user } = setup();
    startClickDraft();

    await user.click(screen.getByRole("textbox", { name: "Title" }));
    await user.click(screen.getByRole("button", { name: "New event" }));
    await user.click(screen.getByRole("button", { name: "More tips" }));

    expect(useDraftStore.getState().gridDraft).not.toBeNull();
  });

  it("keeps the draft while a popover owns the click", async () => {
    const { user } = setup();
    startClickDraft();
    setFloatingLayerReason("datePicker:test", true);

    await user.click(screen.getByText("Empty slot"));

    expect(useDraftStore.getState().gridDraft).not.toBeNull();
  });

  it("keeps a draft that the same press created, as a drag-create does", async () => {
    const { onGridClick, user } = setup();
    onGridClick.mockImplementation(startClickDraft);

    await user.click(screen.getByText("Empty slot"));

    expect(useDraftStore.getState().gridDraft).not.toBeNull();
  });

  it("keeps a new draft once the user has typed a title", async () => {
    const { onGridClick, user } = setup();
    const draft = createGridEventDraft(
      allDayGridSchedule("2026-12-21", "2026-12-22"),
      draftId,
    );
    if (draft.kind !== "create") throw new Error("expected a create draft");
    draftActions.startGridDraft({
      activity: "gridClick",
      draft: { ...draft, values: { ...draft.values, title: "Lunch" } },
    });

    await user.click(screen.getByText("Empty slot"));

    expect(useDraftStore.getState().gridDraft).not.toBeNull();
    expect(onGridClick).toHaveBeenCalledTimes(1);
  });

  it("treats an emptied description as untouched", async () => {
    const { user } = setup();
    const draft = createGridEventDraft(
      allDayGridSchedule("2026-12-21", "2026-12-22"),
      draftId,
    );
    if (draft.kind !== "create") throw new Error("expected a create draft");
    draftActions.startGridDraft({
      activity: "gridClick",
      draft: { ...draft, values: { ...draft.values, description: "<p></p>" } },
    });

    await user.click(screen.getByText("Empty slot"));

    expect(useDraftStore.getState().gridDraft).toBeNull();
  });

  it("leaves an open existing event alone", async () => {
    const { onGridClick, user } = setup();
    startClickDraft();
    const created = useDraftStore.getState().gridDraft;
    if (!created) throw new Error("expected a draft");
    useDraftStore.setState({
      gridDraft: { ...created, kind: "edit" } as never,
    });

    await user.click(screen.getByText("Empty slot"));

    expect(useDraftStore.getState().gridDraft).not.toBeNull();
    expect(onGridClick).toHaveBeenCalledTimes(1);
  });
});
