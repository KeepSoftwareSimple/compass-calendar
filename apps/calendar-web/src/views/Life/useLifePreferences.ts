import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { type LifePreferencesResponse } from "@core/types/life-preferences.contracts";
import { UserApi } from "@web/api/user.api";
import { UserContext } from "@web/auth/compass/user/context/UserContext";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import {
  DEFAULT_LIFE_PREFERENCES,
  hasLifePreferences,
  type LifePreferences,
  readAccountLifePreferences,
  readLifePreferences,
  writeAccountLifePreferences,
  writeLifePreferences,
} from "@web/views/Life/life-preferences.storage";

const MIGRATED_ACCOUNT = "compass.life.migrated-account";

export function useLifePreferences() {
  const { userId, isLoadingProfile } = useContext(UserContext) ?? {};
  const [state, setState] = useState(() => ({
    userId,
    preferences: userId
      ? (readAccountLifePreferences(userId)?.preferences ??
        DEFAULT_LIFE_PREFERENCES)
      : readLifePreferences(),
    ready: !userId,
    error: "",
  }));
  const current = useRef(state);
  current.current = state;
  const session = useRef(0);
  const saved = useRef<LifePreferencesResponse>({
    preferences: null,
    revision: 0,
  });
  const pending = useRef(Promise.resolve());
  const request = useRef<AbortController | null>(null);

  const load = useCallback(
    async (saveFailed = false) => {
      const generation = ++session.current;
      request.current?.abort();
      if (!userId) {
        setState({
          userId,
          preferences: readLifePreferences(),
          ready: true,
          error: "",
        });
        return;
      }
      const cached = readAccountLifePreferences(userId);
      const cachedPreferences = cached?.preferences ?? DEFAULT_LIFE_PREFERENCES;
      const controller = new AbortController();
      request.current = controller;
      const loading = {
        userId,
        preferences: cachedPreferences,
        ready: false,
        error: "",
      };
      current.current = loading;
      setState(loading);
      try {
        let result = await UserApi.getLifePreferences(controller.signal);
        if (session.current !== generation) return;
        const legacy = readLifePreferences();
        if (
          !result.preferences &&
          hasLifePreferences() &&
          !persistentBrowserStore.get(MIGRATED_ACCOUNT)
        ) {
          // The old default birthday is ambiguous and needs explicit confirmation.
          const preferences = {
            ...legacy,
            birthDate:
              legacy.birthDate === "2000-01-01" ? "" : legacy.birthDate,
          };
          result = await UserApi.saveLifePreferences(
            {
              preferences,
              expectedRevision: null,
            },
            controller.signal,
          );
        }
        if (session.current !== generation) return;
        persistentBrowserStore.set(MIGRATED_ACCOUNT, userId);
        saved.current = result;
        writeAccountLifePreferences(userId, result);
        setState({
          userId,
          preferences: result.preferences ?? DEFAULT_LIFE_PREFERENCES,
          ready: true,
          error: saveFailed
            ? "Life settings were not saved. Check the current values and try again."
            : "",
        });
      } catch {
        if (session.current === generation)
          setState({
            userId,
            preferences: cachedPreferences,
            ready: false,
            error: saveFailed
              ? "Life settings were not saved and could not be reloaded."
              : "Life settings could not be loaded.",
          });
      }
    },
    [userId],
  );

  useEffect(() => {
    void load();
    return () => {
      session.current++;
      request.current?.abort();
    };
  }, [load]);

  const update = useCallback(
    (transform: (value: LifePreferences) => LifePreferences) => {
      const previous = current.current;
      if (isLoadingProfile || previous.userId !== userId || !previous.ready)
        return;
      const preferences = transform(previous.preferences);
      const next = { ...previous, preferences, error: "" };
      current.current = next;
      setState(next);
      if (!userId) {
        writeLifePreferences(preferences);
        return;
      }
      const generation = session.current;
      pending.current = pending.current.then(async () => {
        if (session.current !== generation) return;
        try {
          const result = await UserApi.saveLifePreferences({
            preferences,
            expectedRevision: saved.current.revision,
          });
          if (session.current === generation) {
            saved.current = result;
            writeAccountLifePreferences(userId, result);
          }
        } catch {
          // Stop queued writes on conflict/failure; reload the authoritative value.
          if (session.current !== generation) return;
          await load(true);
        }
      });
    },
    [userId, isLoadingProfile, load],
  );

  const matches = state.userId === userId;
  const canEdit = matches && !isLoadingProfile && state.ready;
  const error = matches ? state.error : "";
  return {
    preferences:
      matches && !isLoadingProfile
        ? state.preferences
        : DEFAULT_LIFE_PREFERENCES,
    setPreferences: update,
    canEdit,
    isLoading: !canEdit && !error,
    error,
    retry: () => load(),
  };
}
