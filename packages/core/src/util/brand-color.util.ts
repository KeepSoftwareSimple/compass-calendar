/**
 * Turns a host's brand color into accent colors that stay readable on the
 * guest's page background (light or dark). Pure WCAG math, no dependencies.
 */

type Rgb = readonly [number, number, number];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

/** Accent text and links must read at 4.5:1 against the page background. */
export const BRAND_ACCENT_MIN_CONTRAST = 4.5;

const parseHex = (hex: string): Rgb => {
  const value = hex.replace("#", "");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
};

const toHex = (rgb: Rgb): string =>
  `#${rgb
    .map((channel) =>
      Math.round(Math.min(255, Math.max(0, channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

const mixRgb = (from: Rgb, to: Rgb, amount: number): Rgb => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];

const luminance = (rgb: Rgb): number => {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastRgb = (a: Rgb, b: Rgb): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
};

/** WCAG contrast ratio between two `#rrggbb` colors. */
export const contrastRatio = (a: string, b: string): number =>
  contrastRgb(parseHex(a), parseHex(b));

export interface BrandAccentPalette {
  accent: string;
  accentHover: string;
  accentStrong: string;
  onAccent: string;
  /** True when the brand color was shifted to stay readable. */
  adjusted: boolean;
}

/**
 * The brand color as an accent for a page with `background`. A color too
 * close to the background is darkened (light page) or lightened (dark page)
 * in small steps until it reads at 4.5:1, keeping its hue.
 */
export const brandAccentPalette = (
  brandColor: string,
  background: string,
): BrandAccentPalette => {
  const brand = parseHex(brandColor);
  const page = parseHex(background);
  const towards = luminance(page) > 0.5 ? BLACK : WHITE;

  let accent = brand;
  let step = 0;
  while (contrastRgb(accent, page) < BRAND_ACCENT_MIN_CONTRAST && step < 20) {
    step += 1;
    accent = mixRgb(brand, towards, step * 0.05);
  }

  const onAccent =
    contrastRgb(WHITE, accent) >= contrastRgb(BLACK, accent) ? WHITE : BLACK;
  // Hover and pressed move away from the text color, so text on a hovered
  // or pressed fill reads at least as well as on the resting fill.
  const awayFromText = onAccent === WHITE ? BLACK : WHITE;

  return {
    accent: toHex(accent),
    accentHover: toHex(mixRgb(accent, awayFromText, 0.12)),
    accentStrong: toHex(mixRgb(accent, awayFromText, 0.28)),
    onAccent: toHex(onAccent),
    adjusted: step > 0,
  };
};
