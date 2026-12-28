import { lazy } from "react";
import { importOrReload } from "@web/common/utils/browser/missing-chunk-reload.util";

// Lazy: ShareTimeZonePicker ships in the Week view sidebar chunk on first paint.
// Loads the same async chunk as TimezonePickerDialog so timezone-catalog stays
// off the first-paint graph without adding a second dynamic root.
export const LazyShareTimeZonePickerCombobox = lazy(() =>
  importOrReload(
    () => import("@web/timezone/timezone-combobox-lazy-chunk"),
  ).then((module) => ({ default: module.ShareTimeZonePickerInline })),
);
