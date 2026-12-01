import { importOrReload } from "@web/common/utils/browser/missing-chunk-reload.util";
import { IndexedDbOfflineDataStore } from "./indexeddb-offline-data.store";
import { type OfflineDataStore } from "./offline-data.store";

let store: OfflineDataStore | null = null;
let initPromise: Promise<void> | null = null;
let createStore: () => OfflineDataStore = () => new IndexedDbOfflineDataStore();

/**
 * Get the offline data store singleton.
 *
 * The store is lazily instantiated on first call. To switch persistence
 * implementations (e.g., IndexedDB → SQLite), change the instantiation
 * here.
 */
export function getOfflineDataStore(): OfflineDataStore {
  if (!store) {
    store = createStore();
  }
  return store;
}

/**
 * Test-only: drop the singleton and init promise so the next initialize can
 * retry, and optionally inject a fake store.
 */
export function resetOfflineDataStoreForTests(
  nextStore?: OfflineDataStore | (() => OfflineDataStore),
): void {
  store?.close?.();
  store = null;
  initPromise = null;
  if (nextStore === undefined) {
    createStore = () => new IndexedDbOfflineDataStore();
    return;
  }
  createStore = typeof nextStore === "function" ? nextStore : () => nextStore;
}

/**
 * Initialize the offline data store and run all migrations.
 *
 * This should be called once at app startup. It:
 * 1. Initializes the offline data store (runs schema migrations internally)
 * 2. Runs data migrations (storage-agnostic transformations)
 * 3. Runs external migrations (imports from localStorage, etc.)
 *
 * Safe to call multiple times - subsequent calls return the same promise.
 */
export async function initializeOfflineDataStore(): Promise<void> {
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const offlineDataStore = getOfflineDataStore();
    await offlineDataStore.initialize();

    // Import migrations dynamically to avoid circular dependencies
    const { runAllMigrations } = await importOrReload(
      () => import("@web/common/storage/migrations/migrations"),
    );
    await runAllMigrations(offlineDataStore);
  })().catch((error) => {
    // Allow retry if initialization fails.
    initPromise = null;
    throw error;
  });

  return initPromise;
}

/**
 * Check if the offline data store is ready for operations.
 */
function isOfflineDataStoreReady(): boolean {
  return store?.isReady() ?? false;
}

/**
 * Ensure the offline data store is initialized before performing operations.
 * If not initialized, triggers initialization.
 */
export async function ensureOfflineDataStoreReady(): Promise<void> {
  // The store reports ready as soon as IndexedDB opens, before migrations
  // (including the first-run sample event seed) finish. Wait for those too,
  // or a first read can cache an empty calendar. A failed migration still
  // falls through to reading whatever the open store has.
  if (initPromise) {
    await initPromise.catch(() => undefined);
  }
  if (!isOfflineDataStoreReady()) {
    await initializeOfflineDataStore();
  }
}

export type { MigrationRecord, OfflineDataStore } from "./offline-data.store";
