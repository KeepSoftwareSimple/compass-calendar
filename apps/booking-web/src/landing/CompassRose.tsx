import { useMemo } from "react";

const SIZE = 47;
const CENTER = 23;

/** The homepage's pencil compass rose, as cells with a fixed seed. */
function roseCells() {
  let seed = 1994;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const cells: { x: number; y: number; opacity: number }[] = [];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const dx = x - CENTER;
      const dy = y - CENTER;
      const r = Math.hypot(dx, dy);
      let v = 0;
      if (Math.abs(r - 21.5) < 0.6 || Math.abs(r - 16) < 0.55) v = 1;
      if (Math.abs(dx) / 3.2 + Math.abs(dy) / 22 <= 1) v = dy < 0 ? 1 : 0.45;
      else if (Math.abs(dy) / 3.2 + Math.abs(dx) / 22 <= 1) v = 0.45;
      if (!v || (dx === 0 && dy === 0) || random() < 0.06) continue;
      cells.push({ x, y, opacity: v * (0.35 + random() * 0.65) });
    }
  }
  return cells;
}

/** Decorative compass rose drawn in the current text color. */
export function CompassRose({ className }: { className?: string }) {
  const cells = useMemo(roseCells, []);
  return (
    <svg
      className={className}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {cells.map(({ x, y, opacity }) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={1}
          height={1}
          fillOpacity={opacity.toFixed(2)}
        />
      ))}
    </svg>
  );
}
