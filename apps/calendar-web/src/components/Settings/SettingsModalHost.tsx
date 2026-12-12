import { useMemo } from "react";
import { isMobileOS } from "@web/common/utils/device/device.util";
import { SettingsModal } from "@web/components/Settings/SettingsModal";
import {
  selectIsSettingsOpen,
  selectSettingsPage,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useSettingsBrowserBack } from "@web/settings/useSettingsBrowserBack";

/**
 * Mounts Settings only while it is open. Unmounting on close also clears
 * disconnect confirmation state that used to be reset by leaving the modal
 * mounted. Deliberately a static import, not a chunk boundary: splitting the
 * dialog out fragmented shared boot modules into extra requests that cost
 * more than the split saved (see the 2026-09-13 note in
 * .github/perf/assert-budget.ts).
 *
 * On a phone, MobileMeetView already shows the Meeting page full screen, so
 * the modal stays closed for it rather than stacking a second copy.
 */
export function SettingsModalHost() {
  const isOpen = useSettingsStore(selectIsSettingsOpen);
  const page = useSettingsStore(selectSettingsPage);
  const isMobile = useMemo(() => isMobileOS(), []);
  useSettingsBrowserBack();
  if (!isOpen || (isMobile && page === "booking")) return null;

  return <SettingsModal />;
}
