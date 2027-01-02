import { useSyncExternalStore } from "react";
import { type GoogleConnectionState } from "@core/types/user.types";
import { hasUserEverAuthenticated } from "@web/auth/compass/state/auth.state.util";
import {
  hasGoogleReconnectRequired,
  useGoogleReconnectRequiredVersion,
} from "@web/auth/providers/reconnect.state";
import {
  getGoogleSyncIndicatorOverride,
  subscribeToGoogleSyncUIState,
} from "@web/auth/providers/sync.indicator.state";
import {
  selectGoogleConnectionState,
  selectUserMetadataStatus,
  type UserMetadataStatus,
  useUserMetadataStore,
} from "@web/auth/state/user-metadata.store";
import { type GoogleUiState } from "./connect.types";

type SyncIndicator = ReturnType<typeof getGoogleSyncIndicatorOverride>;

export function resolveGoogleUiState({
  connectionState,
  hasAuthenticated,
  hasMetadata = false,
  hasReconnectRequired = false,
  syncIndicator,
  userMetadataStatus,
}: {
  connectionState: GoogleConnectionState;
  hasAuthenticated: boolean;
  /** Metadata loaded at least once, so a refresh can keep showing it. */
  hasMetadata?: boolean;
  hasReconnectRequired?: boolean;
  syncIndicator: SyncIndicator;
  userMetadataStatus: UserMetadataStatus;
}): GoogleUiState {
  // Terminal reconnect-required must not be overwritten by a transient
  // "syncing" indicator or a lagging healthy metadata snapshot.
  if (connectionState === "RECONNECT_REQUIRED" || hasReconnectRequired) {
    return "RECONNECT_REQUIRED";
  }

  if (syncIndicator === "syncing") return "IMPORTING";

  // Only the first load is "checking". A background refresh (the import
  // poll, SSE, focus) keeps the last known state, or every refresh would
  // flash import UI out and back in.
  if (hasAuthenticated && userMetadataStatus !== "loaded" && !hasMetadata) {
    return "checking";
  }

  return connectionState;
}

// Merges server metadata with transient import overrides. The external
// store subscription keeps every sync indicator aligned as SSE updates arrive.
export function useGoogleUiState(): GoogleUiState {
  const connectionState = useUserMetadataStore(selectGoogleConnectionState);
  const userMetadataStatus = useUserMetadataStore(selectUserMetadataStatus);
  const hasMetadata = useUserMetadataStore((state) => state.current !== null);
  const syncIndicator = useSyncExternalStore(
    subscribeToGoogleSyncUIState,
    getGoogleSyncIndicatorOverride,
    getGoogleSyncIndicatorOverride,
  );
  useGoogleReconnectRequiredVersion();

  // Returning users should not briefly look disconnected while their server
  // metadata is still loading.
  return resolveGoogleUiState({
    connectionState,
    hasAuthenticated: hasUserEverAuthenticated(),
    hasMetadata,
    hasReconnectRequired: hasGoogleReconnectRequired(),
    syncIndicator,
    userMetadataStatus,
  });
}
