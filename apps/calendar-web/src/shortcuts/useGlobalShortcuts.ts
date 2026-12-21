import { type RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { MEETING_PAGE_NUDGE_LETTER } from "@core/shortcuts/binding-keycaps.constants";
import { KEYMAP } from "@core/shortcuts/keymap";
import { useSession } from "@web/auth/compass/session/useSession";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";
import { isOverlayEscapeArmed } from "@web/components/OverlayPanel/overlay-escape";
import { useWelcomeGuideStore } from "@web/components/WelcomeModal/welcome.guide.store";
import { isEventFormOpen } from "@web/events/stores/draft.store";
import { viewActions } from "@web/events/stores/view.store";
import {
  selectIsCmdPaletteOpen,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { isFloatingLayerOpen } from "@web/shortcuts/floating-layer";
import {
  isNoticeActionKeyActive,
  MEETING_PAGE_NUDGE_SHORTCUT_KEY,
} from "@web/shortcuts/notice-focus/useNoticeActionShortcut";
import {
  LIFE_SHORTCUT,
  VIEW_SHORTCUTS,
} from "@web/shortcuts/shortcuts.constants";
import { shortcutHintProgressActions } from "@web/shortcuts/tips/shortcut-tips.progress.store";
import {
  useAppShortcut,
  useAppShortcutUp,
} from "@web/shortcuts/useAppShortcut";
import { useBareLetterShortcut } from "@web/shortcuts/useBareLetterShortcut";
import { useCalendarViewNavigation } from "@web/shortcuts/useCalendarViewNavigation";

/**
 * Registers app-wide shortcuts via {@link useAppShortcut} / {@link useAppShortcutUp}.
 * Mount once under {@link HotkeysProvider} (see `GlobalShortcutsHost` in CompassProvider).
 */
export function useGlobalShortcuts() {
  useNavigationShortcuts();
  useCalendarShellShortcuts();
}

export function useNavigationShortcuts() {
  const navigate = useNavigate();
  const location = useLocation();
  const navigateToCalendarView = useCalendarViewNavigation();
  const inMonth = location.pathname.startsWith(VIEW_SHORTCUTS.month.route);
  const isCmdPaletteOpen = useSettingsStore(selectIsCmdPaletteOpen);
  const dayHotkey = VIEW_SHORTCUTS.day.key.toUpperCase() as RegisterableHotkey;
  const weekHotkey =
    VIEW_SHORTCUTS.week.key.toUpperCase() as RegisterableHotkey;
  const lifeHotkey = LIFE_SHORTCUT.key.toUpperCase() as RegisterableHotkey;

  // macOS swallows the keyup for a letter held with Cmd until Cmd itself is
  // released, then replays it with metaKey already false — which matches the
  // bare "D" view shortcut below and incorrectly navigates to Day view right
  // after a Cmd+D (duplicate event) press. Ignore the Day shortcut for a
  // short window after Mod+D fires to filter out that replayed keyup.
  const suppressDayShortcutUntilRef = useRef(0);

  useAppShortcut(
    "Mod+D",
    () => {
      suppressDayShortcutUntilRef.current = Date.now() + 1000;
    },
    {
      ignoreInputs: false,
      preventDefault: false,
      stopPropagation: false,
    },
  );

  useAppShortcutUp(
    dayHotkey,
    () => {
      if (Date.now() < suppressDayShortcutUntilRef.current) {
        suppressDayShortcutUntilRef.current = 0;
        return;
      }

      if (inMonth && (isFloatingLayerOpen() || isEventFormOpen())) return;
      void navigateToCalendarView("day");
    },
    { shortcutId: "nav-day-view" },
  );

  useAppShortcutUp(
    weekHotkey,
    () => {
      if (inMonth && (isFloatingLayerOpen() || isEventFormOpen())) return;
      void navigateToCalendarView("week");
    },
    { shortcutId: "nav-week-view" },
  );

  useBareLetterShortcut(
    VIEW_SHORTCUTS.month.key,
    () => {
      if (inMonth || isFloatingLayerOpen() || isEventFormOpen()) return false;
      void navigateToCalendarView("month");
      return true;
    },
    "nav-month-view",
  );

  useAppShortcutUp(
    lifeHotkey,
    () => {
      if (!location.pathname.startsWith(LIFE_SHORTCUT.route)) {
        navigate({ to: LIFE_SHORTCUT.route });
      }
    },
    { shortcutId: "nav-life-view" },
  );

  useAppShortcut(
    KEYMAP.commandPalette.hotkey,
    () => {
      // Blur after this gate: first-visit welcome keys live on a focused
      // child, and stealing focus here would leave S / Escape with nowhere
      // to land.
      if (useWelcomeGuideStore.getState().isFirstVisitOpen) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      const wasOpen = useSettingsStore.getState().isCmdPaletteOpen;
      settingsActions.toggleCmdPalette();
      if (!wasOpen) {
        shortcutHintProgressActions.demonstrate("command-palette");
      }
    },
    {
      ignoreInputs: false,
      ignoreAppLock: true,
      shortcutId: "other-palette",
    },
  );

  // Armed only while the palette is open and no OverlayPanel owns Escape.
  // Overlay dismiss and this shortcut both fire on the same key otherwise,
  // which would close the overlay and the palette in one press.
  useAppShortcut(
    "Escape",
    () => {
      if (isOverlayEscapeArmed()) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      settingsActions.closeCmdPalette();
    },
    {
      enabled: isCmdPaletteOpen,
      ignoreInputs: false,
      ignoreAppLock: true,
    },
  );

  useAppShortcut(
    APP_SHORTCUT_BINDINGS.otherSettings.hotkey,
    () => {
      settingsActions.toggleSettings();
    },
    {
      ignoreInputs: false,
      blurOnTrigger: true,
      ignoreAppLock: true,
      shortcutId: "other-settings",
    },
  );

  useMeetingSettingsShortcut();
}

/**
 * Bare `/` opens Settings on the meeting page tab, like the sidebar's Meet
 * icon, and closes it again from there. Stands down while the "Set up
 * meeting page" nudge owns the same key, since that runs the same action.
 */
export function useMeetingSettingsShortcut(
  bookingEnabled = IS_BOOKING_ENABLED,
) {
  const { authenticated } = useSession();
  useBareLetterShortcut(
    MEETING_PAGE_NUDGE_LETTER,
    () => {
      if (
        !authenticated ||
        !bookingEnabled ||
        isNoticeActionKeyActive(MEETING_PAGE_NUDGE_SHORTCUT_KEY)
      )
        return false;
      const { isSettingsOpen, settingsPage } = useSettingsStore.getState();
      if (isSettingsOpen && settingsPage === "booking") {
        settingsActions.closeSettings();
      } else {
        settingsActions.openSettings("booking");
      }
      return true;
    },
    "other-meeting-settings",
  );
}

export function useCalendarShellShortcuts() {
  useAppShortcutUp(
    APP_SHORTCUT_BINDINGS.otherSidebar.hotkey,
    () => viewActions.toggleSidebar(),
    { shortcutId: "other-sidebar" },
  );
}
