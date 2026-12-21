import { useEffect } from "react";
import { ID_SIDEBAR } from "@web/common/constants/web.constants";
import { type GridEventDraft } from "@web/events/event-draft.types";
import {
  draftActions,
  selectDraftId,
  useDraftStore,
} from "@web/events/stores/draft.store";
import { readCalendarEventIdFromElement } from "@web/grid/interaction/view-event-registry";
import { isFloatingLayerOpen } from "@web/shortcuts/floating-layer";

/**
 * Surfaces that belong to the open draft: the sidebar that holds its form
 * (and the form's footer tips), and anything the form pops up.
 */
const INSIDE_DRAFT_SELECTOR = [
  `#${ID_SIDEBAR}`,
  "form",
  "[role=dialog]",
  "[role=alertdialog]",
  "[role=menu]",
  "[role=listbox]",
  "[data-floating-ui-portal]",
].join(", ");

/** Controls whose own click should still run after the draft is discarded. */
const CONTROL_SELECTOR =
  "a, button, input, select, textarea, [role=button], [role=link], [role=tab], [contenteditable=true]";

/** True when a description (possibly editor HTML like `<p></p>`) reads as text. */
const hasText = (html: string) =>
  Boolean(
    html.trim() &&
      new DOMParser()
        .parseFromString(html, "text/html")
        .body.textContent?.trim(),
  );

/**
 * A new draft the user hasn't written anything into yet. Typed details stay:
 * a stray click must not throw away a title, and leaving the view with them
 * still asks first.
 */
const isUntouchedCreateDraft = (draft: GridEventDraft | null) => {
  if (draft?.kind !== "create") return false;
  const { title, description, location, attendees } = draft.values;
  return (
    !title.trim() &&
    !location.trim() &&
    !hasText(description) &&
    !attendees?.length
  );
};

const isInsideDraft = (target: Element, draftId: string | undefined) =>
  Boolean(target.closest(INSIDE_DRAFT_SELECTOR)) ||
  (draftId !== undefined &&
    target instanceof HTMLElement &&
    readCalendarEventIdFromElement(target) === draftId);

/**
 * Discards an open new-event draft when the user clicks anywhere outside it
 * before typing anything into it. The click that dismisses a
 * draft on empty calendar space only dismisses it, so it doesn't also start
 * another draft; a click on a control (a button, link or another event)
 * still does what it says after the draft is gone.
 */
export function discardDraftOnOutsideClick(): () => void {
  // The draft that was open when the press started. A drag that creates a
  // draft ends in a click too, and that click must not discard it.
  let pressDraftId: string | undefined;

  const onPointerDown = (event: PointerEvent) => {
    pressDraftId = undefined;
    if (
      event.button !== 0 ||
      event.isPrimary === false ||
      event.pointerType === "touch" ||
      !(event.target instanceof Element) ||
      isFloatingLayerOpen()
    )
      return;
    const state = useDraftStore.getState();
    if (state.gridDraft?.kind !== "create" || !state.status?.isFormOpen) return;
    const draftId = selectDraftId(state);
    if (isInsideDraft(event.target, draftId)) return;
    pressDraftId = draftId;
  };

  const onClick = (event: MouseEvent) => {
    const pressed = pressDraftId;
    pressDraftId = undefined;
    if (
      pressed === undefined ||
      event.button !== 0 ||
      !(event.target instanceof Element)
    )
      return;
    const state = useDraftStore.getState();
    if (
      !isUntouchedCreateDraft(state.gridDraft) ||
      selectDraftId(state) !== pressed
    )
      return;
    if (isInsideDraft(event.target, pressed)) return;

    draftActions.discard();
    if (event.target.closest(CONTROL_SELECTOR)) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const onPointerCancel = () => {
    pressDraftId = undefined;
  };

  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("pointercancel", onPointerCancel, true);
  return () => {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("pointercancel", onPointerCancel, true);
  };
}

export function useDiscardDraftOnOutsideClick(): void {
  useEffect(() => discardDraftOnOutsideClick(), []);
}
