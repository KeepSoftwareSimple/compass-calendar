import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

const readHandledVersions = (): ReadonlySet<string> => {
  if (!persistentBrowserStore.isAvailable()) return new Set();

  const raw = persistentBrowserStore.get(
    STORAGE_KEYS.APP_UPDATE_NOTICE_HANDLED_VERSIONS,
  );
  if (!raw) return new Set();

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((entry): entry is string => typeof entry === "string"),
    );
  } catch {
    return new Set();
  }
};

export function isAppUpdateNoticeHandled(version: string): boolean {
  return readHandledVersions().has(version);
}

export function markAppUpdateNoticeHandled(version: string): void {
  if (!persistentBrowserStore.isAvailable()) return;

  const next = new Set(readHandledVersions());
  next.add(version);
  persistentBrowserStore.set(
    STORAGE_KEYS.APP_UPDATE_NOTICE_HANDLED_VERSIONS,
    JSON.stringify([...next]),
  );
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function wasAppUpdateToastShownWithinDay(now: number): boolean {
  if (!persistentBrowserStore.isAvailable()) return false;

  const lastShownAt = Number(
    persistentBrowserStore.get(STORAGE_KEYS.APP_UPDATE_TOAST_LAST_SHOWN_AT),
  );
  if (!Number.isFinite(lastShownAt) || lastShownAt <= 0) return false;

  return now - lastShownAt < ONE_DAY_MS;
}

export function markAppUpdateToastShown(at: number): void {
  if (!persistentBrowserStore.isAvailable()) return;

  persistentBrowserStore.set(
    STORAGE_KEYS.APP_UPDATE_TOAST_LAST_SHOWN_AT,
    String(at),
  );
}

export function resetAppUpdateNoticeStorageForTests(): void {
  persistentBrowserStore.remove(
    STORAGE_KEYS.APP_UPDATE_NOTICE_HANDLED_VERSIONS,
  );
  persistentBrowserStore.remove(STORAGE_KEYS.APP_UPDATE_TOAST_LAST_SHOWN_AT);
}
