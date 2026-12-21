import { CalendarIcon } from "@phosphor-icons/react/dist/csr/Calendar";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { useSession } from "@web/auth/compass/session/useSession";
import { IS_BOOKING_ENABLED } from "@web/common/constants/env.constants";
import { type CommandItem } from "@web/components/CommandPalette/command-palette.types";
import { withPaletteShortcut } from "@web/components/CommandPalette/palette-shortcut-telemetry";
import { settingsActions } from "@web/settings/settings.store";

/** Opens Settings on Booking when the feature is on for this install. */
export const useShowBookingCmdItems = (
  bookingEnabled = IS_BOOKING_ENABLED,
): CommandItem[] => {
  const { authenticated } = useSession();

  if (!authenticated || !bookingEnabled) {
    return [];
  }

  return [
    {
      id: "show-booking",
      label: "Meeting settings",
      icon: CalendarIcon,
      keywords: [
        "booking",
        "availability",
        "schedule",
        "meeting link",
        "settings",
      ],
      shortcut: [...APP_SHORTCUT_BINDINGS.otherMeetingSettings.keycaps],
      onClick: withPaletteShortcut("other-meeting-settings", () =>
        settingsActions.openSettings("booking", { fromPalette: true }),
      ),
    },
  ];
};
