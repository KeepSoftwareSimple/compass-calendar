import dayjs from "@core/util/date/dayjs";
import {
  buildQuickTimeSlots,
  canQuickTimeBufferGrow,
  quickTimeFocusedColumnDay,
  quickTimeSequence,
  quickTimeSequenceForHour,
  quickTimeTargetDay,
  resolveQuickTimeStart,
  timedEventsToBusyIntervals,
} from "@web/shortcuts/quick-time/quick-time.util";
import {
  resetEffectiveTimeZoneStoreForTests,
  setPinnedTimeZone,
} from "@web/timezone/effective-timezone.store";
import { afterEach, describe, expect, it } from "bun:test";

const DAY = dayjs("2026-08-05T00:00:00");
const at = (time: string) => dayjs(`2026-08-05T${time}`);
const resolve = (digits: string) =>
  resolveQuickTimeStart(digits, DAY)?.format("HH:mm") ?? null;

describe("resolveQuickTimeStart", () => {
  it("reads four digits as 24-hour time", () => {
    expect(resolve("1100")).toBe("11:00");
    expect(resolve("1130")).toBe("11:30");
    expect(resolve("1700")).toBe("17:00");
    expect(resolve("2330")).toBe("23:30");
  });

  it("takes a leading-zero hour as morning", () => {
    expect(resolve("0500")).toBe("05:00");
    expect(resolve("0900")).toBe("09:00");
  });

  it("reads 12 and 1200 as noon and 0000 as midnight", () => {
    expect(resolve("12")).toBe("12:00");
    expect(resolve("1200")).toBe("12:00");
    expect(resolve("1230")).toBe("12:30");
    expect(resolve("0000")).toBe("00:00");
    expect(resolve("0")).toBe("00:00");
  });

  it("reads a bare hour of 1 to 6 as afternoon", () => {
    expect(resolve("2")).toBe("14:00");
    expect(resolve("6")).toBe("18:00");
    expect(resolve("245")).toBe("14:45");
    expect(resolve("130")).toBe("13:30");
  });

  it("keeps a bare hour of 7 to 11 in the morning", () => {
    expect(resolve("7")).toBe("07:00");
    expect(resolve("1130")).toBe("11:30");
  });

  it("lets a or a leading zero force the morning", () => {
    expect(resolve("245a")).toBe("02:45");
    expect(resolve("0245")).toBe("02:45");
    expect(resolve("245p")).toBe("14:45");
  });

  it("expands one and two digits to the top of the hour", () => {
    expect(resolve("9")).toBe("09:00");
    expect(resolve("11")).toBe("11:00");
    expect(resolve("23")).toBe("23:00");
  });

  it("expands three digits as H:MM", () => {
    expect(resolve("930")).toBe("09:30");
  });

  it("reads a trailing a or p as 12-hour time", () => {
    expect(resolve("2a")).toBe("02:00");
    expect(resolve("215p")).toBe("14:15");
    expect(resolve("12a")).toBe("00:00");
    expect(resolve("12p")).toBe("12:00");
    expect(resolve("1230p")).toBe("12:30");
    expect(resolve("1030a")).toBe("10:30");
    expect(resolve("1130p")).toBe("23:30");
    expect(resolve("13p")).toBeNull();
  });

  it("lands on the target day, not today", () => {
    const start = resolveQuickTimeStart("1700", dayjs("2026-08-09T00:00:00"));

    expect(start?.format("YYYY-MM-DD HH:mm")).toBe("2026-08-09 17:00");
  });

  it("rejects sequences that are not a clock time", () => {
    expect(resolve("99")).toBeNull();
    expect(resolve("2400")).toBeNull();
    expect(resolve("2599")).toBeNull();
    expect(resolve("")).toBeNull();
    expect(resolve("11305")).toBeNull();
  });
});

describe("canQuickTimeBufferGrow", () => {
  it("stops at a 24-hour HHMM, where the buffer commits on its own", () => {
    expect(canQuickTimeBufferGrow("113")).toBe(true);
    expect(canQuickTimeBufferGrow("1700")).toBe(false);
    expect(canQuickTimeBufferGrow("0930")).toBe(false);
    expect(canQuickTimeBufferGrow("2330")).toBe(false);
  });

  it("holds a 10, 11 or 12 o'clock HHMM open for a or p", () => {
    expect(canQuickTimeBufferGrow("1030")).toBe(true);
    expect(canQuickTimeBufferGrow("1130")).toBe(true);
    expect(canQuickTimeBufferGrow("1200")).toBe(true);
    expect(canQuickTimeBufferGrow("1060")).toBe(false);
  });
});

describe("quickTimeSequenceForHour", () => {
  it("advertises the 12-hour sequence for every hour but midnight", () => {
    expect(quickTimeSequenceForHour(1)).toBe("1a");
    expect(quickTimeSequenceForHour(9)).toBe("9a");
    expect(quickTimeSequenceForHour(11)).toBe("11a");
    expect(quickTimeSequenceForHour(12)).toBe("12p");
    expect(quickTimeSequenceForHour(17)).toBe("5p");
    expect(quickTimeSequenceForHour(0)).toBeNull();
  });
});

describe("quickTimeSequence", () => {
  it("teaches the short meridiem form", () => {
    expect(quickTimeSequence(3, 0)).toBe("3a");
    expect(quickTimeSequence(3, 30)).toBe("330a");
    expect(quickTimeSequence(14, 15)).toBe("215p");
    expect(quickTimeSequence(0, 0)).toBe("12a");
    expect(quickTimeSequence(10, 30)).toBe("1030a");
    expect(quickTimeSequence(23, 30)).toBe("1130p");
  });

  it("round-trips every grid step through the typed-time parser", () => {
    for (let minute = 0; minute < 24 * 60; minute += 15) {
      const hour = Math.floor(minute / 60);
      const expected = `${String(hour).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
      expect(resolve(quickTimeSequence(hour, minute % 60))).toBe(expected);
    }
  });
});

describe("quickTimeTargetDay", () => {
  const startOfView = dayjs("2026-08-02T00:00:00");
  const endOfView = dayjs("2026-08-08T23:59:59");

  it("uses today when the view contains it", () => {
    const now = dayjs("2026-08-05T09:00:00");

    expect(
      quickTimeTargetDay(startOfView, endOfView, now).format("YYYY-MM-DD"),
    ).toBe("2026-08-05");
  });

  it("falls back to the first visible day on another week", () => {
    const now = dayjs("2026-09-20T09:00:00");

    expect(
      quickTimeTargetDay(startOfView, endOfView, now).format("YYYY-MM-DD"),
    ).toBe("2026-08-02");
  });

  it("uses a focused column in the view instead of today", () => {
    const now = dayjs("2026-08-05T09:00:00");
    const focused = dayjs("2026-08-04T00:00:00");

    expect(
      quickTimeTargetDay(startOfView, endOfView, now, focused).format(
        "YYYY-MM-DD",
      ),
    ).toBe("2026-08-04");
  });

  it("ignores a focused day outside the view", () => {
    const now = dayjs("2026-08-05T09:00:00");
    const focused = dayjs("2026-09-01T00:00:00");

    expect(
      quickTimeTargetDay(startOfView, endOfView, now, focused).format(
        "YYYY-MM-DD",
      ),
    ).toBe("2026-08-05");
  });
});

describe("quickTimeFocusedColumnDay", () => {
  it("prefers a parked click over the jump-highlighted column", () => {
    expect(
      quickTimeFocusedColumnDay("2026-08-04", ["2026-08-05"])?.format(
        "YYYY-MM-DD",
      ),
    ).toBe("2026-08-04");
  });

  it("uses a single jump-highlighted column", () => {
    expect(
      quickTimeFocusedColumnDay(null, ["2026-08-07"])?.format("YYYY-MM-DD"),
    ).toBe("2026-08-07");
  });

  it("stays unset when jump has not chosen one day", () => {
    expect(quickTimeFocusedColumnDay(null, [])).toBeNull();
    expect(
      quickTimeFocusedColumnDay(null, ["2026-08-02", "2026-08-08"]),
    ).toBeNull();
  });
});

describe("buildQuickTimeSlots", () => {
  it("offers every open hour of the target day except midnight", () => {
    const slots = buildQuickTimeSlots({ busy: [], targetDay: DAY });
    const sequences = slots.map((slot) => slot.sequence);

    expect(sequences).toHaveLength(23);
    expect(sequences[0]).toBe("1a");
    expect(sequences.at(-1)).toBe("11p");
    expect(sequences).toContain("10a");
    expect(sequences).toContain("11a");
    expect(sequences).toContain("12p");
    expect(sequences).not.toContain("12a");
  });

  it("drops the hours an event already covers", () => {
    const slots = buildQuickTimeSlots({
      busy: [
        {
          startMs: at("09:30").valueOf(),
          endMs: at("10:15").valueOf(),
        },
      ],
      targetDay: DAY,
    });

    const sequences = slots.map((slot) => slot.sequence);
    expect(sequences).not.toContain("9a");
    expect(sequences).not.toContain("10a");
    expect(sequences).toContain("8a");
    expect(sequences).toContain("11a");
  });

  it("keeps an hour an event only touches at the boundary", () => {
    const slots = buildQuickTimeSlots({
      busy: [{ startMs: at("10:00").valueOf(), endMs: at("11:00").valueOf() }],
      targetDay: DAY,
    });

    const sequences = slots.map((slot) => slot.sequence);
    expect(sequences).toContain("9a");
    expect(sequences).not.toContain("10a");
    expect(sequences).toContain("11a");
  });
});

describe("timedEventsToBusyIntervals", () => {
  it("keeps only events that have both ends", () => {
    expect(
      timedEventsToBusyIntervals([
        { startDate: at("09:00").format(), endDate: at("10:00").format() },
        { startDate: at("11:00").format() },
        { endDate: at("12:00").format() },
      ]),
    ).toEqual([
      {
        startMs: at("09:00").valueOf(),
        endMs: at("10:00").valueOf(),
      },
    ]);
  });
});

describe("quick time on a DST change day", () => {
  afterEach(() => {
    resetEffectiveTimeZoneStoreForTests();
  });

  const fallBack = () => {
    setPinnedTimeZone("America/Denver");
    return dayjs.tz("2026-11-01", "America/Denver");
  };

  it("places each slot at its advertised wall-clock hour", () => {
    const slots = buildQuickTimeSlots({ busy: [], targetDay: fallBack() });
    const slot = slots.find((candidate) => candidate.sequence === "2p");

    expect(slot?.start).toBe("2026-11-01T14:00:00-07:00");
    expect(slot?.end).toBe("2026-11-01T15:00:00-07:00");
  });

  it("creates the typed time, not an hour earlier", () => {
    expect(resolveQuickTimeStart("1400", fallBack())?.format()).toBe(
      "2026-11-01T14:00:00-07:00",
    );
  });
});
