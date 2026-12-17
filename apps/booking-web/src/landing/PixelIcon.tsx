import {
  MEET_PIXELS,
  type MeetPixelName,
} from "@booking-web/landing/meet-pixels";

const INK: Record<string, string> = {
  "#": "var(--accent)",
  ".": "var(--on-accent)",
  o: "var(--border)",
  s: "var(--surface-panel)",
};

/** Runs of same-colored cells become one rect, so a 16px icon stays small. */
function pixelRects(rows: readonly string[]) {
  const rects: { x: number; y: number; width: number; fill: string }[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const cell = row[x];
      let end = x + 1;
      while (row[end] === cell) end += 1;
      const fill = INK[cell];
      if (fill) rects.push({ x, y, width: end - x, fill });
      x = end;
    }
  });
  return rects;
}

/** A homepage-style pixel icon. Decorative: always hidden from screen readers. */
export function PixelIcon({
  name,
  scale = 3,
  className,
}: {
  name: MeetPixelName;
  scale?: number;
  className?: string;
}) {
  const rows = MEET_PIXELS[name];
  const width = Math.max(...rows.map((row) => row.length));
  return (
    <svg
      className={className}
      width={width * scale}
      height={rows.length * scale}
      viewBox={`0 0 ${width} ${rows.length}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {pixelRects(rows).map(({ x, y, width: w, fill }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={w} height={1} fill={fill} />
      ))}
    </svg>
  );
}
