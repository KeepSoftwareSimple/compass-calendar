import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { readAuthenticated } from "@web/auth/compass/session/auth-session.store";
import {
  availabilityActions,
  selectIsPickingAvailability,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import {
  copyAvailability,
  startPickingAvailability,
} from "@web/availability/copy-availability";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";
import { useDraftStore } from "@web/events/stores/draft.store";
import { isHigherEscapeOwner } from "@web/shortcuts/escape-ownership";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";

const nav = APP_SHORTCUT_BINDINGS;

/**
 * A toggles picking times to offer on the week and day grids. While picking,
 * Mod+Enter copies the message and Escape leaves (after any placed block).
 */
export function useAvailabilityShortcuts() {
  const isPicking = useAvailabilityStore(selectIsPickingAvailability);

  useAppShortcut(
    nav.otherShareAvailability.hotkey,
    () => {
      if (useAvailabilityStore.getState().isPicking) {
        availabilityActions.stop();
        return;
      }
      startPickingAvailability("shortcut");
    },
    { shortcutId: "other-share-availability" },
  );

  useAppShortcut(
    "Mod+Enter",
    () => {
      // Signed-in hosts get a link when they have a Meetings page; the copy
      // falls back to plain times when the link can't be made.
      void copyAvailability({
        withLink: IS_BOOKING_ENABLED && readAuthenticated(),
      });
    },
    { enabled: isPicking, preventDefault: true },
  );

  useAppShortcut(
    "Escape",
    () => {
      if (isHigherEscapeOwner()) return;
      if (useDraftStore.getState().gridDraft) return;
      availabilityActions.stop();
    },
    { enabled: isPicking },
  );
}
