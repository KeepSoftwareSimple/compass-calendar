import { act } from "react";
import dayjs from "@core/util/date/dayjs";
import {
  initialViewState,
  useViewStore,
  viewActions,
} from "@web/events/stores/view.store";
import {
  resetEffectiveTimeZoneStoreForTests,
  setPinnedTimeZone,
} from "@web/timezone/effective-timezone.store";
import {
  computeVisibleDayCount,
  computeVisibleWindowOffset,
  currentWeekWindowStart,
  isAllDayEventInVisibleDays,
  isTimedEventInVisibleDays,
  pagedWindowStart,
  WEEK_DAY_COUNT,
  weekEventQueryRange,
  weekEventsQueryWindow,
  weekViewDateString,
} from "@web/views/Week/util/week-window.util";
import { afterEach, describe, expect, it } from "bun:test";

// Sunday-start week used across the tests
const weekStart = dayjs("2026-06-28T00:00:00.000");
const weekDay = (index: number) => weekStart.add(index, "day");
const windowDays = (offset: number, count: number) =>
  [...Array(count)].map((_, index) => weekDay(offset + index));

afterEach(() => {
  act(() => {
    resetEffectiveTimeZoneStoreForTests();
  });
});

describe("computeVisibleDayCount", () => {
  it("fits the full week on wide tracks", () => {
    expect(computeVisibleDayCount(1728)).toBe(7);
  });

  it("drops days as the track narrows instead of squishing columns", () => {
    // (850 - 50 margin) / 140 usable = 5.7 -> 5 days
    expect(computeVisibleDayCount(850)).toBe(5);
    expect(computeVisibleDayCount(520)).toBe(3);
  });

  it("never goes below one day or above seven", () => {
    expect(computeVisibleDayCount(0)).toBe(1);
    expect(computeVisibleDayCount(100000)).toBe(WEEK_DAY_COUNT);
  });

  it("subtracts a wider gutter when time travel is on", () => {
    // (890 - 50) / 140 = 6 days; (890 - 100) / 140 = 5 days
    expect(computeVisibleDayCount(890)).toBe(6);
    expect(computeVisibleDayCount(890, 100)).toBe(5);
  });
});

describe("currentWeekWindowStart", () => {
  it("starts a narrow window on Sunday when the day fits", () => {
    const thursday = dayjs("2026-10-29T09:00:00");
    expect(currentWeekWindowStart(thursday, 5).format("YYYY-MM-DD")).toBe(
      "2026-10-25",
    );
  });

  it("ends the window on Saturday when the day is past the first page", () => {
    const friday = dayjs("2026-10-30T09:00:00");
    expect(currentWeekWindowStart(friday, 5).format("YYYY-MM-DD")).toBe(
      "2026-10-27",
    );
  });

  it("uses Sunday at full week width", () => {
    const wednesday = dayjs("2026-07-07T09:00:00");
    expect(currentWeekWindowStart(wednesday, 7).format("YYYY-MM-DD")).toBe(
      "2026-07-05",
    );
  });
});

describe("weekViewDateString", () => {
  afterEach(() => {
    useViewStore.setState(initialViewState);
  });

  const showWindow = (offset: number, count: number) =>
    viewActions.updateDates({
      start: weekDay(offset).format(),
      end: weekDay(offset + count - 1)
        .endOf("day")
        .format(),
    });

  it("starts a full week on Sunday, not on the picked day", () => {
    showWindow(0, 7);
    expect(weekViewDateString(weekDay(3))).toBe("2026-06-28");
  });

  it("keeps the picked day visible in a narrow window", () => {
    showWindow(0, 3);
    expect(weekViewDateString(weekDay(5))).toBe("2026-07-01");
  });
});

describe("computeVisibleWindowOffset", () => {
  it("is always 0 for a full week", () => {
    for (let anchorIndex = 0; anchorIndex < 7; anchorIndex++) {
      expect(
        computeVisibleWindowOffset({ anchorIndex, visibleDayCount: 7 }),
      ).toBe(0);
    }
  });

  it("steps through the week from Sunday", () => {
    const offsets = [0, 1, 2, 3, 4, 5, 6].map((anchorIndex) =>
      computeVisibleWindowOffset({ anchorIndex, visibleDayCount: 3 }),
    );
    expect(offsets).toEqual([0, 0, 0, 3, 3, 3, 4]);
  });
});

describe("pagedWindowStart", () => {
  const page = (date: string, direction: 1 | -1, count: number) =>
    pagedWindowStart(dayjs(date), direction, count).format("YYYY-MM-DD");

  it("keeps a six-day window starting on Sunday week after week", () => {
    // Sun Dec 6 -> Mon Dec 7 (last page, ends Saturday) -> Sun Dec 13
    expect(page("2026-12-06", 1, 6)).toBe("2026-12-07");
    expect(page("2026-12-07", 1, 6)).toBe("2026-12-13");
    expect(page("2026-12-13", -1, 6)).toBe("2026-12-07");
    expect(page("2026-12-07", -1, 6)).toBe("2026-12-06");
  });

  it("steps a three-day window through the week", () => {
    expect(page("2026-12-06", 1, 3)).toBe("2026-12-09");
    expect(page("2026-12-09", 1, 3)).toBe("2026-12-10");
    expect(page("2026-12-10", 1, 3)).toBe("2026-12-13");
    expect(page("2026-12-10", -1, 3)).toBe("2026-12-09");
    expect(page("2026-12-09", -1, 3)).toBe("2026-12-06");
  });

  it("pages a full week by seven days", () => {
    expect(page("2026-12-06", 1, 7)).toBe("2026-12-13");
    expect(page("2026-12-06", -1, 7)).toBe("2026-11-29");
  });

  it("keeps a manual shift when paging", () => {
    expect(page("2026-12-07", 1, 5)).toBe("2026-12-12");
    expect(page("2026-12-07", -1, 5)).toBe("2026-12-02");
  });

  it("never pages a window backwards in time, at any width or offset", () => {
    const sunday = dayjs("2026-12-06");
    const regressions: string[] = [];
    for (let visibleDayCount = 1; visibleDayCount <= 7; visibleDayCount++) {
      for (let offset = 0; offset < WEEK_DAY_COUNT; offset++) {
        const start = sunday.add(offset, "day");
        const forward = pagedWindowStart(start, 1, visibleDayCount).diff(
          start,
          "day",
        );
        const backward = pagedWindowStart(start, -1, visibleDayCount).diff(
          start,
          "day",
        );
        if (forward <= 0) {
          regressions.push(
            `count=${visibleDayCount} offset=${offset} forward moved ${forward}d`,
          );
        }
        if (backward >= 0) {
          regressions.push(
            `count=${visibleDayCount} offset=${offset} backward moved ${backward}d`,
          );
        }
      }
    }
    expect(regressions).toEqual([]);
  });

  it("steps between the offsets the week view actually lands on", () => {
    for (let visibleDayCount = 1; visibleDayCount <= 7; visibleDayCount++) {
      const weekStart = dayjs("2026-12-06");
      // The offsets currentWeekWindowStart can produce, which is what
      // pagedWindowStart has to recognise as a page.
      const pages = [
        ...new Set(
          Array.from({ length: WEEK_DAY_COUNT }, (_, anchorIndex) =>
            computeVisibleWindowOffset({ anchorIndex, visibleDayCount }),
          ),
        ),
      ];
      pages.forEach((offset, index) => {
        const start = weekStart.add(offset, "day");
        const expectedForward =
          index === pages.length - 1
            ? weekStart.add(WEEK_DAY_COUNT, "day")
            : weekStart.add(pages[index + 1] as number, "day");
        expect(
          pagedWindowStart(start, 1, visibleDayCount).format("YYYY-MM-DD"),
        ).toBe(expectedForward.format("YYYY-MM-DD"));

        const expectedBackward =
          index === 0
            ? weekStart.subtract(
                WEEK_DAY_COUNT - (pages[pages.length - 1] as number),
                "day",
              )
            : weekStart.add(pages[index - 1] as number, "day");
        expect(
          pagedWindowStart(start, -1, visibleDayCount).format("YYYY-MM-DD"),
        ).toBe(expectedBackward.format("YYYY-MM-DD"));
      });
    }
  });
});

describe("isTimedEventInVisibleDays", () => {
  const event = {
    startDate: weekDay(3).hour(10).format(),
    endDate: weekDay(3).hour(11).format(),
  };

  it("shows an event starting on a visible day", () => {
    expect(isTimedEventInVisibleDays(event, windowDays(2, 3))).toBe(true);
  });

  it("hides an event starting outside the window", () => {
    expect(isTimedEventInVisibleDays(event, windowDays(0, 3))).toBe(false);
    expect(isTimedEventInVisibleDays(event, windowDays(4, 3))).toBe(false);
  });
});

describe("isAllDayEventInVisibleDays", () => {
  // All-day events use exclusive end dates: Mon..Tue spans Mon only
  const singleDay = {
    startDate: weekDay(1).format("YYYY-MM-DD"),
    endDate: weekDay(2).format("YYYY-MM-DD"),
  };
  const multiDay = {
    startDate: weekDay(1).format("YYYY-MM-DD"),
    endDate: weekDay(5).format("YYYY-MM-DD"), // Mon..Thu inclusive
  };

  it("shows a single-day event on its own day", () => {
    expect(isAllDayEventInVisibleDays(singleDay, windowDays(0, 3))).toBe(true);
    expect(isAllDayEventInVisibleDays(singleDay, windowDays(2, 3))).toBe(false);
  });

  it("shows a multi-day event overlapping the window from either side", () => {
    expect(isAllDayEventInVisibleDays(multiDay, windowDays(0, 2))).toBe(true);
    expect(isAllDayEventInVisibleDays(multiDay, windowDays(3, 2))).toBe(true);
    expect(isAllDayEventInVisibleDays(multiDay, windowDays(5, 2))).toBe(false);
  });

  it("does not leak the exclusive end date into the next day", () => {
    // Ends (exclusively) on Friday: hidden in a Fri..Sat window
    expect(isAllDayEventInVisibleDays(multiDay, windowDays(5, 2))).toBe(false);
  });

  it("keeps a date-only all-day event on the pinned calendar day", () => {
    act(() => {
      setPinnedTimeZone("America/Chicago");
    });
    const chicagoWeek = Array.from({ length: 7 }, (_, index) =>
      dayjs.tz("2026-05-17", "America/Chicago").add(index, "day"),
    );

    expect(
      isAllDayEventInVisibleDays(
        { startDate: "2026-05-17", endDate: "2026-05-18" },
        chicagoWeek,
      ),
    ).toBe(true);
    expect(
      isAllDayEventInVisibleDays(
        { startDate: "2026-05-24", endDate: "2026-05-25" },
        chicagoWeek,
      ),
    ).toBe(false);
  });
});

describe("weekEventsQueryWindow", () => {
  it("spans seven local days with an exclusive next-midnight end", () => {
    const { startOfView, endOfView } = weekEventsQueryWindow(weekStart);

    expect(startOfView.format("YYYY-MM-DD HH:mm")).toBe("2026-06-28 00:00");
    expect(endOfView.format("YYYY-MM-DD HH:mm")).toBe("2026-07-05 00:00");
    expect(endOfView.diff(startOfView, "day")).toBe(WEEK_DAY_COUNT);
  });
});

describe("weekEventQueryRange", () => {
  it("formats the same window as weekEventsQueryWindow", () => {
    const { startOfView, endOfView } = weekEventsQueryWindow(weekStart);
    const range = weekEventQueryRange(weekStart);

    expect(range.startDate).toBe(startOfView.format());
    expect(range.endDate).toBe(endOfView.format());
  });
});
