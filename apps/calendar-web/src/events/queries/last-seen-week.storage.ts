import { type QueryClient } from "@tanstack/react-query";
import { type Calendar } from "@core/types/calendar.contracts";
import { getLastKnownEmail } from "@web/auth/compass/state/auth.state.util";
import { calendarQueryKeys } from "@web/calendars/calendar.query";
import { isSentinelCalendarList } from "@web/calendars/local-calendar.sentinel";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { type NormalizedEvents } from "@web/events/event-view.types";
import {
  type EventQueryKey,
  type EventQueryKeyMetadata,
} from "./event.query.types";

/**
 * The signed-in user's calendar list and the week that holds "now", saved in
 * this browser so the next load shows them at once instead of an empty grid.
 * Fresh data replaces them as soon as it arrives, and a failed load leaves
 * them on screen. Tied to the account's email, and removed on sign-out.
 */
type DuplicateCopyEntries =
  NonNullable<NormalizedEvents["duplicateCopies"]> extends ReadonlyMap<
    infer K,
    infer V
  >
    ? Array<[K, V]>
    : never;

interface LastSeenWeek {
  version: 1;
  email: string;
  savedAt: number;
  calendars?: Calendar[];
  week?: {
    key: EventQueryKeyMetadata;
    events: Omit<NormalizedEvents, "duplicateCopies"> & {
      duplicateCopies?: DuplicateCopyEntries;
    };
  };
}

const read = (): LastSeenWeek | null => {
  const raw = persistentBrowserStore.get(STORAGE_KEYS.LAST_SEEN_WEEK);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LastSeenWeek;
    return parsed?.version === 1 && typeof parsed.email === "string"
      ? parsed
      : null;
  } catch {
    return null;
  }
};

const write = (snapshot: LastSeenWeek) => {
  persistentBrowserStore.set(
    STORAGE_KEYS.LAST_SEEN_WEEK,
    JSON.stringify(snapshot),
  );
};

export function clearLastSeenWeek(): void {
  persistentBrowserStore.remove(STORAGE_KEYS.LAST_SEEN_WEEK);
}

const isRemoteWeekKey = (
  key: readonly unknown[],
): key is EventQueryKey & readonly ["events", "week", EventQueryKeyMetadata] =>
  key[0] === "events" &&
  key[1] === "week" &&
  (key[2] as EventQueryKeyMetadata | undefined)?.source === "remote";

const containsNow = (meta: EventQueryKeyMetadata, now: number) =>
  Date.parse(meta.start) <= now && now < Date.parse(meta.end);

/** The saved snapshot for the account this browser last signed in as. */
const readForCurrentAccount = (): LastSeenWeek | null => {
  const email = getLastKnownEmail();
  const snapshot = read();
  if (!email || !snapshot || snapshot.email !== email) return null;
  return snapshot;
};

/**
 * Puts the saved calendars and week into the query cache before the first
 * render. They are marked with the time they were saved, so they count as
 * stale and the normal reads refresh them straight away.
 */
export function seedLastSeenWeek(client: QueryClient, now = Date.now()): void {
  const snapshot = readForCurrentAccount();
  if (!snapshot) return;

  if (
    snapshot.calendars &&
    client.getQueryData(calendarQueryKeys.all) === undefined
  ) {
    client.setQueryData(calendarQueryKeys.all, snapshot.calendars, {
      updatedAt: snapshot.savedAt,
    });
  }

  const week = snapshot.week;
  if (!week || !containsNow(week.key, now)) return;
  const queryKey = ["events", "week", week.key] as const;
  if (client.getQueryData(queryKey) !== undefined) return;
  const { duplicateCopies, ...rest } = week.events;
  const events: NormalizedEvents = {
    ...rest,
    ...(duplicateCopies
      ? {
          duplicateCopies: new Map(duplicateCopies),
        }
      : {}),
  };
  client.setQueryData(queryKey, events, { updatedAt: snapshot.savedAt });
}

/**
 * Saves the calendar list and the current week whenever a real read of
 * either succeeds. Returns the unsubscribe function.
 */
export function persistLastSeenWeek(
  client: QueryClient,
  now: () => number = Date.now,
): () => void {
  return client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success") return;
    if (event.action.manual) return;
    const email = getLastKnownEmail();
    if (!email) return;
    const { queryKey } = event.query;
    const data = event.action.data;
    const previous = read();
    const base: LastSeenWeek =
      previous && previous.email === email
        ? previous
        : { version: 1, email, savedAt: now() };

    if (queryKey[0] === calendarQueryKeys.all[0] && queryKey.length === 1) {
      const calendars = data as Calendar[] | undefined;
      if (!calendars || isSentinelCalendarList(calendars)) return;
      write({ ...base, savedAt: now(), calendars });
      return;
    }

    if (!isRemoteWeekKey(queryKey)) return;
    const meta = queryKey[2];
    if (!containsNow(meta, now())) return;
    const events = data as NormalizedEvents | undefined;
    if (!events) return;
    const { duplicateCopies, ...rest } = events;
    write({
      ...base,
      savedAt: now(),
      week: {
        key: meta,
        events: {
          ...rest,
          ...(duplicateCopies
            ? { duplicateCopies: Array.from(duplicateCopies.entries()) }
            : {}),
        },
      },
    });
  });
}
