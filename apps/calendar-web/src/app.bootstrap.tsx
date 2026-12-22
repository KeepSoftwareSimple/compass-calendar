import "react-datepicker/dist/react-datepicker.css";
import { createRoot } from "react-dom/client";
import "react-toastify/dist/ReactToastify.css";
import "./common/styles/toastify-theme.css";
import { queryClient } from "@web/api/query-client";
import { sessionInit } from "@web/auth/compass/session/SessionProvider";
import {
  applyConnectRedirect,
  readConnectStatus,
} from "@web/auth/providers/connect-status.util";
import { configureGoogleRevocationApiHandler } from "@web/auth/providers/revocation-api.config";
import {
  initializeDatabaseWithErrorHandling,
  showDbInitErrorToast,
} from "@web/common/utils/app-init.util";
import { captureBootShell } from "@web/common/utils/boot/boot-shell.util";
import { mountCompassE2EHelpers } from "@web/common/utils/toast/mount-compass-e2e-helpers";
import { App } from "@web/components/App/App";
import {
  persistLastSeenWeek,
  seedLastSeenWeek,
} from "@web/events/queries/last-seen-week.storage";
import { applyLandingCalendarOpenHandoff } from "@web/landing/landing-calendar-open.util";
import { router } from "@web/routers";
import { hydrateEffectiveTimeZonePreference } from "@web/timezone/effective-timezone.store";
import { repairAccidentalUtcTimeTravelZone } from "@web/timezone/time-travel.store";
import { preloadEventFormOnFirstInput } from "@web/views/Forms/EventForm/EventForm.lazy";
import "./index.css";

export async function bootstrapApp(): Promise<void> {
  hydrateEffectiveTimeZonePreference();
  repairAccidentalUtcTimeTravelZone();
  configureGoogleRevocationApiHandler();

  const connectStatus = readConnectStatus();
  applyLandingCalendarOpenHandoff(
    window.location.pathname,
    new URLSearchParams(window.location.search),
  );

  const container = document.getElementById("root");
  if (!container) {
    throw new Error("Root container with id 'root' not found in index.html");
  }

  captureBootShell();
  // Show the last-seen week at once; fresh reads replace it as they land.
  seedLastSeenWeek(queryClient);
  persistLastSeenWeek(queryClient);
  const root = createRoot(container);
  const dbInitPromise = initializeDatabaseWithErrorHandling();
  sessionInit();
  // biome-ignore lint/suspicious/noConsole: Don't remove this plz.
  console.debug(
    "aHR0cHM6Ly9jb21wYXNzY2FsZW5kYXIubm90aW9uLnNpdGUvaDNsbDAtZGF0LTMwYzIzN2JkZThmNDgwNTdhZmYxZDRiODU0YjAzMjYz",
  );

  mountCompassE2EHelpers();
  root.render(<App />);
  // Arm the input-driven form preload only once the first navigation has
  // resolved. Armed at render, the first mouse move (common while the app is
  // still booting) starts the ~170 KB editor download in competition with
  // the route chunks the first calendar paint is waiting on.
  const unsubscribe = router.subscribe("onResolved", () => {
    unsubscribe();
    preloadEventFormOnFirstInput();
  });

  if (connectStatus) {
    void applyConnectRedirect(connectStatus);
  }

  // Show toasts after app renders (so the toast container is available)
  const { dbInitError } = await dbInitPromise;
  if (dbInitError) {
    console.error(dbInitError);
    showDbInitErrorToast(dbInitError);
  }
}
