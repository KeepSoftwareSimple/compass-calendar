import { useEffect, useRef } from "react";
import { showAppUpdateAvailableToast } from "@web/common/utils/toast/app-update-available.toast";
import {
  isAppUpdateNoticeHandled,
  markAppUpdateNoticeHandled,
  markAppUpdateToastShown,
  wasAppUpdateToastShownWithinDay,
} from "@web/components/Sidebar/SidebarActions/app-update-notice.storage";

/**
 * Surfaces a toast when `/version.json` reports a newer app build, at most
 * once a day. The sidebar refresh button still shows for every newer build.
 */
export function useAppUpdateAvailableNotice(
  isUpdateAvailable: boolean,
  availableVersion: string | null,
): void {
  const lastNotifiedVersionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isUpdateAvailable || !availableVersion) return;
    if (lastNotifiedVersionRef.current === availableVersion) return;
    if (isAppUpdateNoticeHandled(availableVersion)) return;

    const now = Date.now();
    if (wasAppUpdateToastShownWithinDay(now)) return;

    lastNotifiedVersionRef.current = availableVersion;
    markAppUpdateNoticeHandled(availableVersion);
    markAppUpdateToastShown(now);
    showAppUpdateAvailableToast(availableVersion);
  }, [availableVersion, isUpdateAvailable]);
}
