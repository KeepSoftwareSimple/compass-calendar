import { useMemo, useState } from "react";
import { formatTimeZoneAbbreviation } from "@core/timezone/format-timezone-abbreviation";
import {
  selectShareTimeZone,
  setShareTimeZone,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { useFloatingLayer } from "@web/shortcuts/floating-layer";
import {
  TimezoneCombobox,
  type TimezoneComboboxHeadOption,
} from "@web/timezone/TimezoneCombobox";
import { timeZoneCityName } from "@web/timezone/timezone-iana-label.util";

const CALENDAR_ZONE_ID = "calendar-zone";

const zoneLabel = (timeZone: string) =>
  `${timeZoneCityName(timeZone)} (${formatTimeZoneAbbreviation(timeZone)})`;

/**
 * Which zone the shared times are written in, and the zone the guest's page
 * opens in. Starts on the calendar's zone; pick the guest's to save them the
 * math.
 */
export function ShareTimeZonePicker({
  calendarTimeZone,
}: {
  calendarTimeZone: string;
}) {
  const shareTimeZone = useAvailabilityStore(selectShareTimeZone);
  const [isOpen, setIsOpen] = useState(false);
  useFloatingLayer("availability:time-zone", isOpen);
  const timeZone = shareTimeZone ?? calendarTimeZone;
  const label = zoneLabel(timeZone);

  const headOptions = useMemo<TimezoneComboboxHeadOption[]>(
    () => [
      {
        id: CALENDAR_ZONE_ID,
        label: "Your timezone",
        description: zoneLabel(calendarTimeZone),
        selected: shareTimeZone === null,
        value: null,
      },
    ],
    [calendarTimeZone, shareTimeZone],
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-text-muted">Times in</span>
        <button
          aria-expanded={isOpen}
          aria-label={`Times in ${label}. Change timezone`}
          className="c-focus-ring min-w-0 truncate rounded-xs px-1 py-0.5 text-text underline hover:bg-surface-overlay"
          onClick={() => setIsOpen((open) => !open)}
          type="button"
        >
          {label}
        </button>
      </div>
      {isOpen ? (
        <fieldset
          className="m-0 min-w-0 border-0 p-0"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            setIsOpen(false);
          }}
        >
          <legend className="sr-only">Timezone for shared times</legend>
          <TimezoneCombobox
            headOptions={headOptions}
            inputRef={(node) => node?.focus()}
            onSelect={(next) => {
              setShareTimeZone(next === calendarTimeZone ? null : next);
              setIsOpen(false);
            }}
            searchLabel="Search timezones for shared times"
            sortAround={calendarTimeZone}
            value={shareTimeZone}
          />
        </fieldset>
      ) : null}
    </div>
  );
}
