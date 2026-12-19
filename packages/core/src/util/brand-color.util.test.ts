import {
  BRAND_ACCENT_MIN_CONTRAST,
  brandAccentPalette,
  contrastRatio,
} from "@core/util/brand-color.util";

const LIGHT_BACKGROUND = "#f3eee2";
const DARK_BACKGROUND = "#06090f";

describe("brandAccentPalette", () => {
  it("keeps a brand color that already reads on the page", () => {
    const palette = brandAccentPalette("#1d4ed8", LIGHT_BACKGROUND);
    expect(palette.accent).toBe("#1d4ed8");
    expect(palette.adjusted).toBe(false);
    expect(palette.onAccent).toBe("#ffffff");
  });

  it("darkens a pale color on a light page until it reads", () => {
    const palette = brandAccentPalette("#facc15", LIGHT_BACKGROUND);
    expect(palette.adjusted).toBe(true);
    expect(
      contrastRatio(palette.accent, LIGHT_BACKGROUND),
    ).toBeGreaterThanOrEqual(BRAND_ACCENT_MIN_CONTRAST);
  });

  it("lightens a dark color on a dark page until it reads", () => {
    const palette = brandAccentPalette("#1e1b4b", DARK_BACKGROUND);
    expect(palette.adjusted).toBe(true);
    expect(
      contrastRatio(palette.accent, DARK_BACKGROUND),
    ).toBeGreaterThanOrEqual(BRAND_ACCENT_MIN_CONTRAST);
  });

  it("picks button text that reads on the accent and its hover", () => {
    for (const brand of ["#facc15", "#16a34a", "#9333ea", "#000000"]) {
      for (const background of [LIGHT_BACKGROUND, DARK_BACKGROUND]) {
        const palette = brandAccentPalette(brand, background);
        expect(
          contrastRatio(palette.onAccent, palette.accent),
        ).toBeGreaterThanOrEqual(BRAND_ACCENT_MIN_CONTRAST);
        expect(
          contrastRatio(palette.onAccent, palette.accentHover),
        ).toBeGreaterThanOrEqual(
          contrastRatio(palette.onAccent, palette.accent),
        );
      }
    }
  });
});
