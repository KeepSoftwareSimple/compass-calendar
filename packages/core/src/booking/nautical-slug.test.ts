import {
  NAUTICAL_SLUG_ADJECTIVES,
  NAUTICAL_SLUG_NOUNS,
  nauticalSlugFromSeed,
} from "@core/booking/nautical-slug";
import { BookingSlugSchema } from "@core/types/booking.contracts";
import { describe, expect, it } from "bun:test";

describe("nauticalSlugFromSeed", () => {
  it("gives the same adjective-noun name for the same seed", () => {
    const slug = nauticalSlugFromSeed("abcdef123456");
    expect(nauticalSlugFromSeed("abcdef123456")).toBe(slug);
    const [adjective, noun] = slug.split("-");
    expect(NAUTICAL_SLUG_ADJECTIVES).toContain(adjective as never);
    expect(NAUTICAL_SLUG_NOUNS).toContain(noun as never);
  });

  it("spreads different seeds across many names", () => {
    const names = new Set(
      Array.from({ length: 200 }, (_, i) => nauticalSlugFromSeed(`seed${i}`)),
    );
    expect(names.size).toBeGreaterThan(150);
  });

  it("makes a valid meeting address from every word pair", () => {
    for (const adjective of NAUTICAL_SLUG_ADJECTIVES) {
      for (const noun of NAUTICAL_SLUG_NOUNS) {
        expect(
          BookingSlugSchema.safeParse(`${adjective}-${noun}`).success,
        ).toBe(true);
      }
    }
  });

  it("keeps each word list free of repeats", () => {
    expect(new Set(NAUTICAL_SLUG_ADJECTIVES).size).toBe(
      NAUTICAL_SLUG_ADJECTIVES.length,
    );
    expect(new Set(NAUTICAL_SLUG_NOUNS).size).toBe(NAUTICAL_SLUG_NOUNS.length);
  });
});
