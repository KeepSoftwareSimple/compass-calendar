import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

const BOOKING_SPEC_PATH = "docs/features/booking.md";

const BOOKING_SUPPORT_DOC_PATHS = [
  "docs/architecture/glossary.md",
  "docs/development/feature-file-map.md",
  "docs/acceptance/shortcuts.md",
  "docs/frontend/shortcut-commandments.md",
] as const;

/**
 * Stale v1.8 product terms. Buffer and max meetings per day came back as
 * live settings, so they are no longer stale.
 */
const STALE_BOOKING_TERMS =
  /\b(?:BookingAddressSetup|BookingLimitsFieldset|weekly-hours\.parse|9-12,\s*1-5|welcome text|invite others)\b/i;

const STALE_V19_BOOKING_TERMS =
  /grouped weekly hours|weekly-hours\.rows|\bUnavailable:|\bLive at\b|Pending, maybe|keeps only the first interval|a weekday belongs to at most one row/i;

const STALE_V110_BOOKING_TERMS =
  /Times in .*Change it under|Copy cancel link|Copy reschedule link|Essentials: duration, weekly hours, and destination/i;

const STALE_MEETING_MOD_CHORDS = /\bMod\+(?:[4-9]|U)\b/;

function staleLines(
  content: string,
  options: { includeMeetingModChords: boolean },
): string[] {
  const lines = content.split("\n");
  return lines.flatMap((line, index) => {
    const matchesV18Term = STALE_BOOKING_TERMS.test(line);
    const matchesV19Term = STALE_V19_BOOKING_TERMS.test(line);
    const matchesV110Term = STALE_V110_BOOKING_TERMS.test(line);
    const matchesMeetingMod =
      options.includeMeetingModChords && STALE_MEETING_MOD_CHORDS.test(line);
    if (
      !matchesV18Term &&
      !matchesV19Term &&
      !matchesV110Term &&
      !matchesMeetingMod
    ) {
      return [];
    }

    return [`${index + 1}: ${line.trim()}`];
  });
}

describe("booking doc drift", () => {
  it("docs/features/booking.md has no stale booking terms", () => {
    const content = readFileSync(BOOKING_SPEC_PATH, "utf8");
    expect(staleLines(content, { includeMeetingModChords: true })).toEqual([]);
  });

  for (const path of BOOKING_SUPPORT_DOC_PATHS) {
    it(`${path} has no stale booking file references or Meeting Mod chords`, () => {
      const content = readFileSync(path, "utf8");
      expect(
        staleLines(content, {
          includeMeetingModChords: false,
        }),
      ).toEqual([]);
    });
  }
});
