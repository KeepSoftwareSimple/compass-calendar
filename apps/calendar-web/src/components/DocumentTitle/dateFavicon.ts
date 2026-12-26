import { type ThemeName } from "@web/settings/theme/theme.constants";

// The homepage's 16x16 pixel calendar (landing/desktop.js PIXELS.calendar),
// drawn on a 16-unit grid so it stays crisp at 16px and 32px tab sizes.
// # frame and digits, . paper, r header band, o page edge.
const CALENDAR = [
  "  #  #    #  #  ",
  " ############## ",
  " #rrrrrrrrrrrr# ",
  " #rr##rrrr##rr# ",
  " ############## ",
  " #............# ",
  " #............# ",
  " #............# ",
  " #............# ",
  " #............# ",
  " #............# ",
  " #............# ",
  " #..........oo# ",
  " ############## ",
  "  oooooooooooo  ",
  "                ",
];

// 3x5 digits, row by row, same glyphs as the homepage.
const DIGITS = [
  "#####.##.##.###",
  "##..#..#..#.###",
  "###..#####..###",
  "###..####..####",
  "#.##.####..#..#",
  "####..###..####",
  "####..####.####",
  "###..#..#..#..#",
  "####.#####.####",
  "####.####..####",
];

const INK: Record<ThemeName, Record<string, string>> = {
  "light-beach": { "#": "#2b2a27", ".": "#f6f3ea", r: "#948b74", o: "#a89c81" },
  "dark-abyss": { "#": "#c6d0d9", ".": "#121a23", r: "#4e6374", o: "#4e5a66" },
};

/** The pixel calendar's rows with `day` (1-31) stamped on the page. */
export function dateFaviconPixels(day: number): string[] {
  const rows = CALENDAR.map((row) => [...row]);
  const digits = String(day);
  const left = digits.length === 1 ? 6 : 4;
  [...digits].forEach((digit, i) => {
    const glyph = DIGITS[Number(digit)];
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 3; x++) {
        if (glyph[y * 3 + x] === "#") rows[6 + y][left + i * 4 + x] = "#";
      }
    }
  });
  return rows.map((row) => row.join(""));
}

export function dateFaviconSvg(day: number, theme: ThemeName): string {
  const ink = INK[theme];
  let rects = "";
  dateFaviconPixels(day).forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const c = row[x];
      let end = x + 1;
      while (row[end] === c) end++;
      if (c !== " ") {
        rects += `<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${ink[c]}"/>`;
      }
      x = end;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects}</svg>`;
}

// 32px PNG: Safari shows PNG tab icons but not SVG ones, so the SVG is only
// the fallback where a canvas can't draw (tests, very old browsers).
const PNG_SIZE = 32;

function dateFaviconPng(day: number, theme: ThemeName): string | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = PNG_SIZE;
    canvas.height = PNG_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const ink = INK[theme];
    const scale = PNG_SIZE / 16;
    dateFaviconPixels(day).forEach((row, y) => {
      [...row].forEach((c, x) => {
        if (c === " ") return;
        ctx.fillStyle = ink[c];
        ctx.fillRect(x * scale, y * scale, scale, scale);
      });
    });
    const png = canvas.toDataURL("image/png");
    return png.startsWith("data:image/png") ? png : null;
  } catch {
    return null;
  }
}

export function dateFaviconHref(day: number, theme: ThemeName): string {
  return (
    dateFaviconPng(day, theme) ??
    `data:image/svg+xml,${encodeURIComponent(dateFaviconSvg(day, theme))}`
  );
}
