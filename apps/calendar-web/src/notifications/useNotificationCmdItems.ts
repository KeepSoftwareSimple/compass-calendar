import { BellIcon } from "@phosphor-icons/react/dist/csr/Bell";
import { BellSlashIcon } from "@phosphor-icons/react/dist/csr/BellSlash";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/dist/csr/EnvelopeSimple";
import { useSession } from "@web/auth/compass/session/useSession";
import { type CommandItem } from "@web/components/CommandPalette/command-palette.types";
import { getNotificationPort } from "@web/notifications/notification.port";
import {
  notificationActions,
  useNotificationsEffectivelyOn,
} from "@web/notifications/notification.state";
import { settingsActions } from "@web/settings/settings.store";

export function useNotificationCmdItems(): CommandItem[] {
  const isOn = useNotificationsEffectivelyOn();
  const { authenticated } = useSession();
  const items: CommandItem[] = [];

  // Only device reminders depend on browser notification support.
  if (getNotificationPort().isSupported()) {
    items.push({
      id: "toggle-event-notifications",
      label: isOn
        ? "Disable event notifications"
        : "Enable event notifications",
      icon: isOn ? BellSlashIcon : BellIcon,
      keywords: ["notifications", "notify", "alert", "reminder", "upcoming"],
      onClick: () => {
        if (isOn) {
          notificationActions.disable("palette");
          return;
        }
        void notificationActions.enable("palette");
      },
    });
  }

  if (authenticated) {
    items.push({
      id: "weekly-reflection-settings",
      label: "Weekly reflection emails",
      icon: EnvelopeSimpleIcon,
      keywords: ["notification", "review", "week", "subscribe", "enable"],
      onClick: () =>
        settingsActions.openSettings("notifications", {
          fromPalette: true,
          focus: "weekly-reflection",
        }),
    });
  }

  return items;
}
