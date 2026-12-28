import { useMemo } from "react";
import { formatTimeZoneAbbreviation } from "@core/timezone/format-timezone-abbreviation";
import {
  selectShareTimeZone,
  setShareTimeZone,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import {
  TimezoneCombobox,
  type TimezoneComboboxHeadOption,
} from "@web/timezone/TimezoneCombobox";
import { timeZoneCityName } from "@web/timezone/timezone-iana-label.util";

const CALENDAR_ZONE_ID = "calendar-zone";

const zoneLabel = (timeZone: string) =>
  `${timeZoneCityName(timeZone)} (${formatTimeZoneAbbreviation(timeZone)})`;

export function ShareTimeZonePickerCombobox({
  calendarTimeZone,
  onClose,
}: {
  calendarTimeZone: string;
  onClose: () => void;
}) {
  const shareTimeZone = useAvailabilityStore(selectShareTimeZone);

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
    <fieldset
      className="m-0 min-w-0 border-0 p-0"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
    >
      <legend className="sr-only">Timezone for shared times</legend>
      <TimezoneCombobox
        headOptions={headOptions}
        inputRef={(node) => node?.focus()}
        onSelect={(next) => {
          setShareTimeZone(next === calendarTimeZone ? null : next);
          onClose();
        }}
        searchLabel="Search timezones for shared times"
        sortAround={calendarTimeZone}
        value={shareTimeZone}
      />
    </fieldset>
  );
}
