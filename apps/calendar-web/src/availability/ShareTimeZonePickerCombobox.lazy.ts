import { lazy } from "react";
import { importOrReload } from "@web/common/utils/browser/missing-chunk-reload.util";

// Lazy: ShareTimeZonePicker mounts from AvailabilityPanel on the boot path, so a
// static TimezoneCombobox import would put timezone-catalog on every page load.
export const LazyShareTimeZonePickerCombobox = lazy(() =>
  importOrReload(
    () => import("@web/availability/ShareTimeZonePickerCombobox"),
  ).then((module) => ({ default: module.ShareTimeZonePickerCombobox })),
);
