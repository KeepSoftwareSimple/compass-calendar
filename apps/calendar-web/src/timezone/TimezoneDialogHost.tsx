import { Suspense } from "react";
import { settingsActions } from "@web/settings/settings.store";
import { usePaletteAwareOverlayDismiss } from "@web/settings/usePaletteAwareOverlayDismiss";
import { LazyTimezonePickerDialog } from "@web/timezone/TimezonePickerDialog.lazy";
import {
  selectTimezoneDialogOpen,
  selectTimezoneDialogPurpose,
  timezoneDialogActions,
  useTimezoneDialogStore,
} from "@web/timezone/timezone-dialog.store";

export function TimezoneDialogHost() {
  const isOpen = useTimezoneDialogStore(selectTimezoneDialogOpen);
  const purpose = useTimezoneDialogStore(selectTimezoneDialogPurpose);
  const { skipFocusRestoreRef, handleDismiss } = usePaletteAwareOverlayDismiss(
    isOpen,
    timezoneDialogActions.close,
  );

  if (!isOpen) return null;

  // Choosing a zone finishes the task, so don't return to the command palette.
  const handleCommit = () => {
    settingsActions.clearOverlayOpenedFromPalette();
    timezoneDialogActions.close();
  };

  return (
    <Suspense fallback={null}>
      <LazyTimezonePickerDialog
        onDismiss={handleDismiss}
        onCommit={handleCommit}
        purpose={purpose}
        skipFocusRestoreRef={skipFocusRestoreRef}
      />
    </Suspense>
  );
}
