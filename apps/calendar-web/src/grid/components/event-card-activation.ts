import { type KeyboardEvent, type MouseEvent } from "react";
import { type GridEvent } from "@web/common/types/web.event.types";
import { DirtyParser } from "@web/common/utils/parse/dirty.parser";
import { getGridDraftId } from "@web/events/grid-event-draft.adapter";
import { useDraftStore } from "@web/events/stores/draft.store";
import { dispatchGridEventContextMenuFromElement } from "@web/shortcuts/context-menu/dispatch-grid-event-context-menu";
import { pulseClickTaughtShortcut } from "@web/shortcuts/pointer-intent/pulseClickTaughtShortcut";
import { isRealMouseClick } from "@web/shortcuts/pointer-intent/real-mouse-click";
import { recordHandledShortcutInvocation } from "@web/shortcuts/tips/shortcut-telemetry";

/**
 * Enter opens the event form; Space opens the context menu, like right-click.
 * Shared by TimedEventCard and AllDayEventCard so card keyboard behavior
 * cannot drift.
 */
export const gridEventCardActivationKeyDown =
  (event: GridEvent, onEventKeyDown?: (event: GridEvent) => void) =>
  (keyEvent: KeyboardEvent<HTMLDivElement>) => {
    if (keyEvent.key !== "Enter" && keyEvent.key !== " ") {
      return;
    }

    // Claimed either way: Space would scroll the grid and Enter would reach
    // the row beneath, even when no handler is wired up.
    keyEvent.preventDefault();
    keyEvent.stopPropagation();

    if (keyEvent.key === " ") {
      // Held (auto-repeat) or modified Space must not open the menu again.
      const modified =
        keyEvent.shiftKey ||
        keyEvent.altKey ||
        keyEvent.metaKey ||
        keyEvent.ctrlKey;
      if (keyEvent.repeat || modified) {
        return;
      }
      dispatchGridEventContextMenuFromElement(keyEvent.currentTarget);
      recordHandledShortcutInvocation("edit-menu");
      return;
    }

    if (!onEventKeyDown) {
      return;
    }

    onEventKeyDown(event);
    recordHandledShortcutInvocation("edit-open");
  };

/** Open the same event as Enter without replacing an unsaved draft. */
export const gridEventCardActivationClick =
  (event: GridEvent, open?: (event: GridEvent) => void) =>
  (click: MouseEvent<HTMLDivElement>) => {
    if (
      !open ||
      click.defaultPrevented ||
      click.button !== 0 ||
      click.altKey ||
      click.ctrlKey ||
      click.metaKey ||
      click.shiftKey
    )
      return;
    if (
      click.target instanceof Element &&
      click.target.closest("a, button, input, [contenteditable=true]")
    )
      return;
    const { gridDraft, status } = useDraftStore.getState();
    if (
      gridDraft &&
      getGridDraftId(gridDraft) !== event._id &&
      (gridDraft.kind === "create" || DirtyParser.isGridDraftDirty(gridDraft))
    )
      return;
    click.stopPropagation();
    open(event);
    if (isRealMouseClick(click) && !status?.isFormOpen) {
      pulseClickTaughtShortcut("edit-open", {
        message: "On a focused event, press {0} to open it.",
        keys: [["Enter"]],
      });
    }
  };
