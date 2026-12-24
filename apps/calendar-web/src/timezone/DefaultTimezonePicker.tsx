import { formatTimeZoneAbbreviation } from "@core/timezone/format-timezone-abbreviation";
import { settingsActions } from "@web/settings/settings.store";
import {
  useEffectiveTimeZone,
  usePinnedTimeZone,
} from "@web/timezone/effective-timezone.store";
import { timezoneDialogActions } from "@web/timezone/timezone-dialog.store";
import { timeZoneCityName } from "@web/timezone/timezone-iana-label.util";

export function DefaultTimezonePicker() {
  const timeZone = useEffectiveTimeZone();
  const pinnedTimeZone = usePinnedTimeZone();
  const abbreviation = formatTimeZoneAbbreviation(timeZone);
  const label =
    pinnedTimeZone === null
      ? `Auto (${abbreviation})`
      : `${timeZoneCityName(timeZone)} (${abbreviation})`;

  return (
    <div>
      <p className="mb-1 text-sm text-text">Default timezone</p>
      <button
        aria-label={`Default timezone: ${label}`}
        className="c-focus-ring h-9 w-full rounded-xs border border-border-strong bg-surface px-2.5 text-left text-sm text-text hover:bg-surface-panel"
        onClick={() => {
          settingsActions.closeSettings();
          timezoneDialogActions.open();
        }}
        type="button"
      >
        {label}
      </button>
    </div>
  );
}
