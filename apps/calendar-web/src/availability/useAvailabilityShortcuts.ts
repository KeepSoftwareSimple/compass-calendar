import { useEffect } from "react";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { KEYMAP } from "@core/shortcuts/keymap";
import { readAuthenticated } from "@web/auth/compass/session/auth-session.store";
import {
  availabilityActions,
  selectIsPickingAvailability,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import {
  copyAvailability,
  startPickingAvailability,
  undoAvailability,
} from "@web/availability/copy-availability";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";
import {
  selectIsEventFormOpen,
  useDraftStore,
} from "@web/events/stores/draft.store";
import { isHigherEscapeOwner } from "@web/shortcuts/escape-ownership";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";

const nav = APP_SHORTCUT_BINDINGS;

/** Week and Day views that can pick times right now. */
let mountedHosts = 0;

/**
 * Leaving for a view that can't pick (Month, Life) ends the round, so the
 * panel never sits in a view with no grid to pick on. Day and Week swap
 * hosts in one commit, so the check waits a tick.
 */
function useStopPickingWhenNoGrid() {
  useEffect(() => {
    mountedHosts += 1;
    return () => {
      mountedHosts -= 1;
      setTimeout(() => {
        if (mountedHosts === 0) availabilityActions.stop();
      }, 0);
    };
  }, []);
}

/**
 * A toggles picking times to offer on the week and day grids. While picking,
 * Mod+Enter copies the message, Mod+Z steps back a pick (or restores the last
 * round's), and Escape leaves (after any placed block).
 */
export function useAvailabilityShortcuts() {
  const isPicking = useAvailabilityStore(selectIsPickingAvailability);
  useStopPickingWhenNoGrid();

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
      // An open event form owns Mod+Enter (save).
      if (selectIsEventFormOpen(useDraftStore.getState())) return;
      // Signed-in hosts get a link when they have a Meetings page; the copy
      // falls back to plain times when the link can't be made.
      void copyAvailability({
        withLink: IS_BOOKING_ENABLED && readAuthenticated(),
      });
    },
    { enabled: isPicking, preventDefault: true },
  );

  useAppShortcut(
    KEYMAP.undo.hotkey,
    (event) => {
      if (event.shiftKey) return;
      undoAvailability();
    },
    { enabled: isPicking, ignoreInputs: true, preventDefault: true },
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
