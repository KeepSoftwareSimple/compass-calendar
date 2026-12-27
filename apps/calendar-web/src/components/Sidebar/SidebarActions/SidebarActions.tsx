import { CalendarPlusIcon } from "@phosphor-icons/react/dist/csr/CalendarPlus";
import { CommandIcon } from "@phosphor-icons/react/dist/csr/Command";
import { GearIcon } from "@phosphor-icons/react/dist/csr/Gear";
import { KeyboardIcon } from "@phosphor-icons/react/dist/csr/Keyboard";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { useSession } from "@web/auth/compass/session/useSession";
import { useGoogleUiState } from "@web/auth/providers/useProviderUiState";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";
import { ShortcutLevelBadge } from "@web/components/Sidebar/SidebarActions/ShortcutLevelBadge";
import { SidebarShareAvailabilityButton } from "@web/components/Sidebar/SidebarActions/SidebarShareAvailabilityButton";
import { FOOTER_ICON_BUTTON_CLASS } from "@web/components/Sidebar/SidebarActions/sidebar-footer.constants";
import { SidebarRefreshButton } from "@web/components/Sidebar/SidebarRefreshButton";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import {
  selectIsShortcutsOpen,
  useViewStore,
  viewActions,
} from "@web/events/stores/view.store";
import {
  selectIsCmdPaletteOpen,
  selectIsSettingsOpen,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { type ShortcutOverlaySection } from "@web/shortcuts/shortcuts-overlay.types";

interface SidebarActionsProps {
  sections: ShortcutOverlaySection[];
  /** Day and Week: show the Share availability toggle. */
  showShareAvailability?: boolean;
}

export const SidebarActions = ({
  sections,
  showShareAvailability = false,
}: SidebarActionsProps) => {
  const { authenticated } = useSession();
  const isShortcutsOpen = useViewStore(selectIsShortcutsOpen);
  const isCmdPaletteOpen = useSettingsStore(selectIsCmdPaletteOpen);
  const isSettingsOpen = useSettingsStore(selectIsSettingsOpen);
  const googleState = useGoogleUiState();
  const isCalendarSyncing = googleState === "IMPORTING";

  const toggleCmdPalette = () => {
    if (isCmdPaletteOpen) {
      settingsActions.closeCmdPalette();
    } else {
      settingsActions.openCmdPalette();
    }
  };

  const shortcutsActionLabel = isShortcutsOpen
    ? "Close shortcuts"
    : "Open shortcuts";

  return (
    <div className="@container flex h-12 shrink-0 items-center justify-start border-border border-t px-3">
      <div
        className="flex shrink-0 items-center @min-[256px]:gap-2"
        data-testid="sidebar-footer-actions"
      >
        <TooltipWrapper
          description={shortcutsActionLabel}
          shortcut="?"
          shortcutId="other-shortcuts"
          onClick={viewActions.toggleShortcuts}
        >
          <button
            aria-label={shortcutsActionLabel}
            className={FOOTER_ICON_BUTTON_CLASS}
            type="button"
          >
            <KeyboardIcon
              aria-hidden="true"
              size={16}
              weight={isShortcutsOpen ? "fill" : "regular"}
            />
          </button>
        </TooltipWrapper>
        <TooltipWrapper
          description="Open settings"
          shortcut={["Mod", ","]}
          shortcutId="other-settings"
          onClick={() => settingsActions.openSettings()}
        >
          <button
            aria-label="Open settings"
            className={FOOTER_ICON_BUTTON_CLASS}
            type="button"
          >
            <GearIcon
              aria-hidden="true"
              size={16}
              weight={isSettingsOpen ? "fill" : "regular"}
            />
          </button>
        </TooltipWrapper>
        <TooltipWrapper
          description="Open command palette"
          shortcut={["Mod", "K"]}
          shortcutId="other-palette"
          onClick={toggleCmdPalette}
        >
          <button
            aria-label={
              isCalendarSyncing
                ? "Open command palette, syncing in the background"
                : "Open command palette"
            }
            className={FOOTER_ICON_BUTTON_CLASS}
            type="button"
          >
            <span className="relative flex size-4 items-center justify-center">
              <CommandIcon
                aria-hidden="true"
                size={16}
                weight={isCmdPaletteOpen ? "fill" : "regular"}
              />
              {isCalendarSyncing ? (
                <CommandIcon
                  aria-hidden="true"
                  className="c-sync-icon-wave absolute inset-0 text-text"
                  size={16}
                  weight={isCmdPaletteOpen ? "fill" : "regular"}
                />
              ) : null}
            </span>
          </button>
        </TooltipWrapper>
        {showShareAvailability && <SidebarShareAvailabilityButton />}
        {authenticated && IS_BOOKING_ENABLED && (
          <TooltipWrapper
            description="Meeting page settings"
            shortcut={[...APP_SHORTCUT_BINDINGS.otherMeetingSettings.keycaps]}
            shortcutId="other-meeting-settings"
            onClick={() => settingsActions.openSettings("booking")}
          >
            <button
              aria-label="Meeting page settings"
              className={FOOTER_ICON_BUTTON_CLASS}
              type="button"
            >
              <CalendarPlusIcon aria-hidden="true" size={16} />
            </button>
          </TooltipWrapper>
        )}
        <ShortcutLevelBadge sections={sections} />
        <SidebarRefreshButton />
      </div>
    </div>
  );
};
