import { dateFaviconPixels, dateFaviconSvg } from "./dateFavicon";
import { describe, expect, it } from "bun:test";

describe("dateFaviconPixels", () => {
  it("stamps a two-digit day on the page", () => {
    const rows = dateFaviconPixels(24);
    // Top row of "2" (###) then "4" (#.#), four columns apart.
    expect(rows[6].slice(4, 11)).toBe("###.#.#");
    expect(rows).toHaveLength(16);
    expect(rows.every((row) => row.length === 16)).toBe(true);
  });

  it("centers a one-digit day", () => {
    const rows = dateFaviconPixels(8);
    expect(rows[6].slice(5, 10)).toBe(".###.");
  });

  it("draws a different icon for each day", () => {
    const days = Array.from({ length: 31 }, (_, i) =>
      dateFaviconPixels(i + 1).join(""),
    );
    expect(new Set(days).size).toBe(31);
  });
});

describe("dateFaviconSvg", () => {
  it("uses the light and dark theme inks", () => {
    const light = dateFaviconSvg(24, "light-beach");
    const dark = dateFaviconSvg(24, "dark-abyss");
    expect(light).toContain('fill="#2b2a27"');
    expect(dark).toContain('fill="#c6d0d9"');
    expect(light).not.toBe(dark);
  });
});
