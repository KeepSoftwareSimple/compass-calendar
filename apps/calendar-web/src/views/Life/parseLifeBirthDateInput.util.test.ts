import dayjs from "@core/util/date/dayjs";
import {
  LIFE_BIRTH_DATE_MIN,
  LIFE_BIRTH_DATE_MIN_YEAR,
  lifeBirthDateDraftPreview,
  lifeBirthDateGridAnchor,
  parseLifeBirthDateInput,
} from "@web/views/Life/parseLifeBirthDateInput.util";
import { describe, expect, it } from "bun:test";

const today = dayjs("2026-01-01");
const minDate = LIFE_BIRTH_DATE_MIN;
const maxDate = new Date(2026, 0, 1);
const options = { today, minDate, maxDate };

const ymd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

describe("parseLifeBirthDateInput", () => {
  it.each([
    ["1993-04-12", "1993-04-12"],
    ["4/12/1993", "1993-04-12"],
    ["12/4/1993", "1993-12-04"],
    ["Apr 12 1993", "1993-04-12"],
    ["12 April 1993", "1993-04-12"],
    ["April 1993", "1993-04-01"],
  ] as const)("parses %s", (input, expectedYmd) => {
    const result = parseLifeBirthDateInput(input, options);
    expect(result.kind).toBe("date");
    if (result.kind === "date") {
      expect(ymd(result.date)).toBe(expectedYmd);
    }
  });

  it("treats a four-digit value as a year jump", () => {
    const result = parseLifeBirthDateInput("1993", options);
    expect(result).toEqual({
      kind: "year",
      year: 1993,
      preview: "1993 · pick day",
    });
  });

  it("notes ambiguous U.S. month/day order", () => {
    const result = parseLifeBirthDateInput("4/12/1993", options);
    expect(result.kind).toBe("date");
    if (result.kind === "date") {
      expect(result.usesMonthDayOrder).toBe(true);
      expect(lifeBirthDateDraftPreview(result, "4/12/1993")).toBe(
        "Apr 12, 1993 · month/day",
      );
    }
  });

  it("rejects future birth dates", () => {
    const result = parseLifeBirthDateInput("2027-01-01", options);
    expect(result).toEqual({
      kind: "invalid",
      message: "Birth date cannot be in the future",
    });
  });

  it("rejects dates before the shared minimum", () => {
    const result = parseLifeBirthDateInput("1899-12-31", options);
    expect(result).toEqual({
      kind: "invalid",
      message: "Enter a date in 1900 or later",
    });
  });

  // The bound belongs to `options.minDate`, not to a literal in this module.
  // Pinning a non-default minDate keeps the year branch, the full-date branch
  // and the copy that explains them from drifting apart: before this, a bare
  // year was compared against a hardcoded 1900 and both messages named 1900
  // whatever bound the caller passed.
  describe("honours the caller's minDate", () => {
    const raised = {
      today,
      minDate: new Date(1950, 0, 1),
      maxDate,
    };

    it("rejects a bare year below it", () => {
      expect(parseLifeBirthDateInput("1949", raised)).toEqual({
        kind: "invalid",
        message: "Enter a year between 1950 and 2026",
      });
    });

    it("accepts a bare year at it", () => {
      expect(parseLifeBirthDateInput("1950", raised)).toEqual({
        kind: "year",
        year: 1950,
        preview: "1950 · pick day",
      });
    });

    it("names it in the full-date message", () => {
      expect(parseLifeBirthDateInput("1945-01-01", raised)).toEqual({
        kind: "invalid",
        message: "Enter a date in 1950 or later",
      });
    });
  });

  // Both birth-date entry points (the sidebar field and the Life intro prompt)
  // pass this constant, so the accepted range cannot differ between them.
  it("exposes January 1 of the minimum year as the shared bound", () => {
    expect(LIFE_BIRTH_DATE_MIN_YEAR).toBe(1900);
    expect(LIFE_BIRTH_DATE_MIN.getFullYear()).toBe(LIFE_BIRTH_DATE_MIN_YEAR);
    expect(LIFE_BIRTH_DATE_MIN.getMonth()).toBe(0);
    expect(LIFE_BIRTH_DATE_MIN.getDate()).toBe(1);
  });

  it("rejects unparseable input", () => {
    expect(parseLifeBirthDateInput("not a date", options).kind).toBe("invalid");
  });

  it("maps parsed dates to a grid month and day cursor", () => {
    const parsed = parseLifeBirthDateInput("4/12/1993", options);
    expect(parsed.kind).toBe("date");
    if (parsed.kind !== "date") return;
    const anchor = lifeBirthDateGridAnchor(parsed);
    expect(anchor?.month.format("YYYY-MM")).toBe("1993-04");
    expect(anchor?.cursor.date()).toBe(12);
  });

  it("maps a year-only parse to January of that year", () => {
    const parsed = parseLifeBirthDateInput("1993", options);
    expect(parsed.kind).toBe("year");
    if (parsed.kind !== "year") return;
    const anchor = lifeBirthDateGridAnchor(parsed);
    expect(anchor?.month.format("YYYY-MM")).toBe("1993-01");
    expect(anchor?.cursor.date()).toBe(1);
  });
});
