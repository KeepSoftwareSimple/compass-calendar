import { type ComponentType, useEffect, useState } from "react";
import { formatTimeZoneAbbreviation } from "@core/timezone/format-timezone-abbreviation";
import {
  selectShareTimeZone,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { importOrReload } from "@web/common/utils/browser/missing-chunk-reload.util";
import { useFloatingLayer } from "@web/shortcuts/floating-layer";
import { preloadPlaceTimeZoneSearch } from "@web/timezone/place-timezone-search.lazy";
import { timeZoneCityName } from "@web/timezone/timezone-iana-label.util";

type ShareTimeZonePickerComboboxProps = {
  calendarTimeZone: string;
  onClose: () => void;
};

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
  const [Combobox, setCombobox] =
    useState<ComponentType<ShareTimeZonePickerComboboxProps> | null>(null);
  useFloatingLayer("availability:time-zone", isOpen);
  const timeZone = shareTimeZone ?? calendarTimeZone;
  const label = zoneLabel(timeZone);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void importOrReload(
      () => import("@web/availability/ShareTimeZonePickerCombobox"),
    ).then((module) => {
      if (!cancelled) {
        setCombobox(() => module.ShareTimeZonePickerCombobox);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const openPicker = () => {
    preloadPlaceTimeZoneSearch();
    setIsOpen(true);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-text-muted">Times in</span>
        <button
          aria-expanded={isOpen}
          aria-label={`Times in ${label}. Change timezone`}
          className="c-focus-ring min-w-0 truncate rounded-xs px-1 py-0.5 text-text underline hover:bg-surface-overlay"
          onClick={() => (isOpen ? setIsOpen(false) : openPicker())}
          type="button"
        >
          {label}
        </button>
      </div>
      {isOpen && Combobox ? (
        <Combobox
          calendarTimeZone={calendarTimeZone}
          onClose={() => setIsOpen(false)}
        />
      ) : null}
    </div>
  );
}
