/** The pixel compass needle from the homepage menubar, drawn at 2px a cell. */
export function CompassBrandMark({ className }: { className?: string }) {
  return (
    <svg
      className={className ?? "brand-mark"}
      viewBox="0 0 11 11"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <path
        fill="var(--accent)"
        d="M5 0h1v1h-1zM4 1h3v1h-3zM4 2h3v1h-3zM3 3h5v1h-5zM3 4h5v1h-5zM2 5h3v1h-3zM6 5h3v1h-3zM3 6h1v1h-1zM7 6h1v1h-1zM3 7h1v1h-1zM7 7h1v1h-1zM4 8h1v1h-1zM6 8h1v1h-1zM4 9h1v1h-1zM6 9h1v1h-1zM5 10h1v1h-1z"
      />
      <path
        fill="var(--on-accent)"
        d="M5 5h1v1h-1zM4 6h3v1h-3zM4 7h3v1h-3zM5 8h1v1h-1zM5 9h1v1h-1z"
      />
    </svg>
  );
}
