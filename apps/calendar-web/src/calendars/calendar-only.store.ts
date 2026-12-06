import { useSyncExternalStore } from "react";
import { type CalendarId } from "@core/types/domain-primitives";
import { createExternalStore } from "@web/common/utils/external-store.util";

type OnlyCalendar = { readonly calendarId: CalendarId } | null;

/**
 * "Show only this calendar" (Shift+digit in a focused calendar list, or the
 * row's Only button). A view filter layered over the persisted hidden-id set
 * by the calendars query's `select`, so turning it off restores exactly the
 * calendars the user had enabled. In memory on purpose: a reload shows all
 * enabled calendars again, and the hidden set, reflection settings and undo
 * history are never touched.
 */
const onlyCalendarStore = createExternalStore<OnlyCalendar>(null);

/** Same id turns it off; another id switches to that calendar. */
export function toggleOnlyCalendar(calendarId: CalendarId): boolean {
  const isSameCalendar =
    onlyCalendarStore.get()?.calendarId === calendarId;
  onlyCalendarStore.set(isSameCalendar ? null : { calendarId });
  return !isSameCalendar;
}

export function clearOnlyCalendar(): void {
  onlyCalendarStore.set(null);
}

export function useOnlyCalendar(): OnlyCalendar {
  return useSyncExternalStore(
    onlyCalendarStore.subscribe,
    onlyCalendarStore.get,
  );
}

/** Test-only: registered in reset-stores.ts for between-test cleanup. */
export function resetOnlyCalendarStoreForTests(): void {
  onlyCalendarStore.set(null);
}
