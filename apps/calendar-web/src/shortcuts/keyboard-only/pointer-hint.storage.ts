import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";

const store = persistentBrowserStore;

export const readPointerHintDismissedPermanently = (): boolean =>
  store.get(STORAGE_KEYS.POINTER_HINT_DISMISSED_PERMANENTLY) === "true";

export const writePointerHintDismissedPermanently = () => {
  store.set(STORAGE_KEYS.POINTER_HINT_DISMISSED_PERMANENTLY, "true");
};

export const readEventJumpCoachLearned = (): boolean =>
  store.get(STORAGE_KEYS.EVENT_JUMP_COACH_LEARNED) === "true";

export const writeEventJumpCoachLearned = () => {
  store.set(STORAGE_KEYS.EVENT_JUMP_COACH_LEARNED, "true");
};

/** Test-only reset for the persisted pointer hint flags. */
export const resetPointerHintPersistenceForTests = () => {
  store.remove(STORAGE_KEYS.POINTER_HINT_DISMISSED_PERMANENTLY);
  store.remove(STORAGE_KEYS.EVENT_JUMP_COACH_LEARNED);
};
