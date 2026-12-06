import { createMockCalendar } from "@web/__tests__/utils/factories/calendar.factory";
import { applyClientVisibility } from "@web/calendars/apply-client-visibility";
import {
  clearOnlyCalendar,
  resetOnlyCalendarStoreForTests,
  toggleOnlyCalendar,
} from "@web/calendars/calendar-only.store";
import { afterEach, describe, expect, it } from "bun:test";

const work = createMockCalendar({ name: "Work" });
const home = createMockCalendar({ name: "Home" });
const gym = createMockCalendar({ name: "Gym" });

const visibleNames = (onlyId?: string, hidden: string[] = []) =>
  applyClientVisibility([work, home, gym], new Set(hidden), onlyId)
    .filter((calendar) => calendar.isVisible)
    .map((calendar) => calendar.name);

describe("only-calendar store", () => {
  afterEach(resetOnlyCalendarStoreForTests);

  it("turns on, switches, and turns off with the same id", () => {
    expect(toggleOnlyCalendar(work.id)).toBe(true);
    expect(toggleOnlyCalendar(home.id)).toBe(true);
    expect(toggleOnlyCalendar(home.id)).toBe(false);
  });

  it("starts over after clearing", () => {
    toggleOnlyCalendar(work.id);
    clearOnlyCalendar();
    expect(toggleOnlyCalendar(work.id)).toBe(true);
  });
});

describe("applyClientVisibility with an only-calendar id", () => {
  it("shows that calendar alone, even if it is hidden", () => {
    expect(visibleNames(home.id, [home.id, gym.id])).toEqual(["Home"]);
  });

  it("falls back to the hidden set for an id no longer in the list", () => {
    expect(visibleNames("gone", [gym.id])).toEqual(["Work", "Home"]);
  });
});
