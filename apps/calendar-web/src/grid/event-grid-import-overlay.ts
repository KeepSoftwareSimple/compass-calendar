import { type SyncConnectionSummary } from "@core/types/user.types";
import { type GoogleUiState } from "@web/auth/providers/connect.types";
import {
  isFirstImportFailed,
  isFirstImportInProgress,
} from "@web/auth/providers/connect.util";

/**
 * How the grid shows a first-ever import: "empty" centers the pirate on an
 * empty range, "partial" keeps a small note up once some calendars have
 * landed, so the week doesn't look like it missed the rest.
 */
export type EventGridImportProgress = "empty" | "partial" | null;

/**
 * First-import overlays. `googleState` alone cannot tell a first-ever import
 * apart from routine catch-up on an established account: both collapse to
 * IMPORTING. Callers pass `queryReady` in their own query terms (week uses
 * `isSuccess`; day uses not-pending and not-load-error).
 */
export function eventGridFirstImportFlags({
  connection,
  googleState,
  hasVisibleEvents,
  queryReady,
}: {
  connection?: SyncConnectionSummary | null;
  googleState: GoogleUiState;
  hasVisibleEvents: boolean;
  queryReady: boolean;
}): {
  importProgress: EventGridImportProgress;
  isImportFailed: boolean;
} {
  const emptyReady = queryReady && !hasVisibleEvents;
  const importing =
    googleState === "IMPORTING" && isFirstImportInProgress(connection);
  return {
    importProgress: importing ? (emptyReady ? "empty" : "partial") : null,
    isImportFailed: emptyReady && isFirstImportFailed(connection),
  };
}
