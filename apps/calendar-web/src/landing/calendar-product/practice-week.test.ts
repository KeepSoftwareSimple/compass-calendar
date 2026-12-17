import {
  describeDraft,
  moveDraft,
  parsePracticeTime,
} from "@web/landing/calendar-product/practice-week";
import { describe, expect, it } from "bun:test";

const startOf = (input: string) => {
  const parsed = parsePracticeTime(input);
  return parsed.ok ? describeDraft({ day: 1, start: parsed.start }) : parsed;
};

describe("practice week", () => {
  it("reads the times people type in Compass", () => {
    expect(startOf("11a")).toBe("Tue 11:00 AM");
    expect(startOf("11 am")).toBe("Tue 11:00 AM");
    expect(startOf("1130")).toBe("Tue 11:30 AM");
    expect(startOf("930")).toBe("Tue 9:30 AM");
    expect(startOf("2:30p")).toBe("Tue 2:30 PM");
    expect(startOf("12p")).toBe("Tue 12:00 PM");
    expect(startOf("3")).toBe("Tue 3:00 PM");
    expect(startOf("14:00")).toBe("Tue 2:00 PM");
    expect(startOf("10:07")).toBe("Tue 10:00 AM");
  });

  it("explains times it cannot place", () => {
    expect(startOf("lunch")).toEqual({ ok: false, reason: "unreadable" });
    expect(startOf("13p")).toEqual({ ok: false, reason: "unreadable" });
    expect(startOf("8a")).toEqual({ ok: false, reason: "outside" });
    expect(startOf("5p")).toEqual({ ok: false, reason: "outside" });
  });

  it("nudges by 15 minutes and moves by a day, inside the week", () => {
    const draft = { day: 1, start: 8 };
    expect(describeDraft(moveDraft(draft, "ArrowDown"))).toBe("Tue 11:15 AM");
    expect(describeDraft(moveDraft(draft, "ArrowRight"))).toBe("Wed 11:00 AM");
    expect(moveDraft({ day: 0, start: 0 }, "ArrowUp")).toEqual({
      day: 0,
      start: 0,
    });
    expect(moveDraft({ day: 4, start: 28 }, "ArrowRight")).toEqual({
      day: 4,
      start: 28,
    });
    expect(moveDraft({ day: 4, start: 28 }, "ArrowDown")).toEqual({
      day: 4,
      start: 28,
    });
  });
});
