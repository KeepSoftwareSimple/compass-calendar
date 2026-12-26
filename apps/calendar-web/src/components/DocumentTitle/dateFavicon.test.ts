import {
  dateFaviconHref,
  dateFaviconPixels,
  dateFaviconSvg,
} from "./dateFavicon";
import { afterEach, describe, expect, it, spyOn } from "bun:test";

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

describe("dateFaviconHref", () => {
  const spies: { mockRestore: () => void }[] = [];
  afterEach(() => {
    for (const spy of spies.splice(0)) spy.mockRestore();
  });

  // Safari doesn't show SVG tab icons, so browsers with a canvas get a PNG.
  it("draws a PNG when a canvas is available", () => {
    const fills: string[] = [];
    const ctx = {
      set fillStyle(color: string) {
        fills.push(color);
      },
      fillRect: () => {},
    };
    spies.push(
      spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
        ctx as unknown as CanvasRenderingContext2D,
      ),
      spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
        "data:image/png;base64,stub",
      ),
    );

    expect(dateFaviconHref(24, "light-beach")).toBe(
      "data:image/png;base64,stub",
    );
    expect(fills).toContain("#2b2a27");
  });

  it("falls back to the SVG without a canvas", () => {
    spies.push(
      spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null),
    );

    expect(dateFaviconHref(24, "light-beach")).toStartWith(
      "data:image/svg+xml,",
    );
  });
});
