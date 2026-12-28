import { DirtyParser } from "@web/common/utils/parse/dirty.parser";
import { type GridEventDraft } from "@web/events/event-draft.types";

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
export const isUntouchedCreateDraft = (draft: GridEventDraft | null) => {
  if (draft?.kind !== "create") return false;
  const { title, description, location, attendees } = draft.values;
  return (
    !title.trim() &&
    !location.trim() &&
    !hasText(description) &&
    !attendees?.length
  );
};

/**
 * A draft that holds nothing the user would lose: a new draft with nothing
 * typed, or an opened event with no edits yet. Dragging an event can close
 * one of these instead of being blocked by it.
 */
export const isUntouchedGridDraft = (draft: GridEventDraft | null) => {
  if (!draft) return false;
  if (draft.kind === "create") return isUntouchedCreateDraft(draft);
  return !DirtyParser.isGridDraftDirty(draft);
};
