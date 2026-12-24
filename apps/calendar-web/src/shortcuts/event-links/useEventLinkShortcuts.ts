import { useQueryClient } from "@tanstack/react-query";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { openExternalUrl } from "@web/common/utils/browser/open-external-url.util";
import { getFocusedCalendarEvent } from "@web/common/utils/event/event.util";
import { getEventLinks } from "@web/events/event-links.util";
import { findEventInCache } from "@web/events/queries/event.query.cache";
import { isEventFormOpen, useDraftStore } from "@web/events/stores/draft.store";
import { hasFloatingLayerReason } from "@web/shortcuts/floating-layer";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";
import { copyMeetingLinkUrl } from "@web/views/Forms/EventForm/conference-link.util";

const SHORTCUT_OPTIONS = {
  ignoreInputs: false,
  preventDefault: true,
  stopPropagation: true,
} as const;

/**
 * Mod+Shift+O opens and Mod+Shift+L copies the event's first link: the open
 * form's or context menu's draft, else the focused grid event. No link, no-op.
 */
export function useEventLinkShortcuts() {
  const queryClient = useQueryClient();

  const resolveFirstLink = (keyboardEvent: KeyboardEvent): string | null => {
    if (isEventFormOpen() || hasFloatingLayerReason("contextMenu")) {
      const draft = useDraftStore.getState().gridDraft;
      if (!draft) return null;
      const source =
        draft.kind === "edit" && draft.source.content.kind === "details"
          ? draft.source.content
          : null;
      return (
        getEventLinks({
          conference: source?.conference,
          location: draft.values.location,
          description: draft.values.description,
        })[0]?.url ?? null
      );
    }
    const focused = getFocusedCalendarEvent(keyboardEvent);
    if (!focused) return null;
    const content = findEventInCache(queryClient, focused.eventId)?.content;
    return content?.kind === "details"
      ? (getEventLinks(content)[0]?.url ?? null)
      : null;
  };

  useAppShortcut(
    APP_SHORTCUT_BINDINGS.editOpenMeetingLink.hotkey,
    (keyboardEvent) => {
      const url = resolveFirstLink(keyboardEvent);
      if (url) openExternalUrl(url);
    },
    { ...SHORTCUT_OPTIONS, shortcutId: "edit-open-meeting-link" },
  );

  useAppShortcut(
    APP_SHORTCUT_BINDINGS.editCopyMeetingLink.hotkey,
    (keyboardEvent) => {
      const url = resolveFirstLink(keyboardEvent);
      if (url) void copyMeetingLinkUrl(url);
    },
    { ...SHORTCUT_OPTIONS, shortcutId: "edit-copy-meeting-link" },
  );
}
