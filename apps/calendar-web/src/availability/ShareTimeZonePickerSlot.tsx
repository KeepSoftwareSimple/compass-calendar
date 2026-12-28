import { type ComponentType, useEffect, useState } from "react";
import { importOrReload } from "@web/common/utils/browser/missing-chunk-reload.util";

/**
 * Loads ShareTimeZonePicker after the panel mounts so the picker graph stays
 * off the Week view download until someone actually opens share-availability.
 */
export function ShareTimeZonePickerSlot({
  calendarTimeZone,
}: {
  calendarTimeZone: string;
}) {
  const [Picker, setPicker] = useState<ComponentType<{
    calendarTimeZone: string;
  }> | null>(null);

  useEffect(() => {
    void importOrReload(
      () => import("@web/availability/ShareTimeZonePicker"),
    ).then((module) => setPicker(() => module.ShareTimeZonePicker));
  }, []);

  if (!Picker) {
    return null;
  }

  return <Picker calendarTimeZone={calendarTimeZone} />;
}
