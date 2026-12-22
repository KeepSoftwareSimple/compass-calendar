import { QueryClient } from "@tanstack/react-query";
import { type Calendar } from "@core/types/calendar.contracts";
import { createMockCalendar } from "@web/__tests__/utils/factories/calendar.factory";
import {
  clearAuthenticationState,
  markUserAsAuthenticated,
} from "@web/auth/compass/state/auth.state.util";
import { calendarQueryKeys } from "@web/calendars/calendar.query";
import { type NormalizedEvents } from "@web/events/event-view.types";
import {
  clearLastSeenWeek,
  persistLastSeenWeek,
  seedLastSeenWeek,
} from "@web/events/queries/last-seen-week.storage";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";

const NOW = Date.parse("2026-12-22T15:29:00.000Z");
const thisWeek = {
  source: "remote" as const,
  start: "2026-12-20T00:00:00-06:00",
  end: "2026-12-27T00:00:00-06:00",
};
const nextWeek = {
  source: "remote" as const,
  start: "2026-12-27T00:00:00-06:00",
  end: "2027-01-03T00:00:00-06:00",
};
const weekKey = (meta: typeof thisWeek) => ["events", "week", meta] as const;

const events = {
  ids: ["evt-1"],
  entities: { "evt-1": { id: "evt-1", title: "Write" } },
  duplicateCopies: new Map([
    ["evt-1", [{ label: "Work", backgroundColor: "#fff" }]],
  ]),
} as unknown as NormalizedEvents;

/** A fresh page load: new cache, same browser storage. */
const reload = () => {
  const client = new QueryClient();
  seedLastSeenWeek(client, NOW);
  return client;
};

const fetchInto = async (
  client: QueryClient,
  queryKey: readonly unknown[],
  data: unknown,
) => {
  await client.fetchQuery({ queryKey, queryFn: async () => data });
};

describe("last-seen week", () => {
  let calendars: Calendar[];

  beforeEach(() => {
    localStorage.clear();
    markUserAsAuthenticated("ada@example.com");
    calendars = [createMockCalendar({ name: "Work" })];
  });

  afterEach(() => {
    clearLastSeenWeek();
    clearAuthenticationState();
  });

  it("shows the week and calendars from the last visit on the next load", async () => {
    const first = new QueryClient();
    const stop = persistLastSeenWeek(first, () => NOW);
    await fetchInto(first, calendarQueryKeys.all, calendars);
    await fetchInto(first, weekKey(thisWeek), events);
    stop();

    const next = reload();

    expect(next.getQueryData(calendarQueryKeys.all)).toEqual(calendars);
    const week = next.getQueryData<NormalizedEvents>(weekKey(thisWeek));
    expect(week?.ids).toEqual(events.ids);
    expect(week?.duplicateCopies?.get(events.ids[0])).toEqual([
      { label: "Work", backgroundColor: "#fff" },
    ]);
    // Seeded data counts as stale, so the normal reads refresh it at once.
    expect(
      next.getQueryState(weekKey(thisWeek))?.dataUpdatedAt,
    ).toBeLessThanOrEqual(NOW);
  });

  it("only keeps the week that holds today", async () => {
    const first = new QueryClient();
    const stop = persistLastSeenWeek(first, () => NOW);
    await fetchInto(first, weekKey(thisWeek), events);
    await fetchInto(first, weekKey(nextWeek), { ids: [], entities: {} });
    stop();

    expect(
      reload().getQueryData<NormalizedEvents>(weekKey(thisWeek))?.ids,
    ).toEqual(events.ids);
  });

  it("never shows one account's week to another", async () => {
    const first = new QueryClient();
    const stop = persistLastSeenWeek(first, () => NOW);
    await fetchInto(first, weekKey(thisWeek), events);
    stop();

    markUserAsAuthenticated("grace@example.com");

    expect(reload().getQueryData(weekKey(thisWeek))).toBeUndefined();
  });

  it("is gone after sign-out", async () => {
    const first = new QueryClient();
    const stop = persistLastSeenWeek(first, () => NOW);
    await fetchInto(first, weekKey(thisWeek), events);
    stop();

    clearLastSeenWeek();

    expect(reload().getQueryData(weekKey(thisWeek))).toBeUndefined();
  });
});
