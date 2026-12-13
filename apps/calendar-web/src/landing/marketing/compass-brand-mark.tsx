export function CompassBrandMark({ className }: { className?: string }) {
  return (
    <svg
      className={className ?? "brand-mark"}
      viewBox="0 0 16 16"
      aria-hidden="true"
      shapeRendering="crispEdges"
      fill="currentColor"
    >
      <path d="M5 0h6v1H5zM3 1h2v1H3zm8 0h2v1h-2zM2 2h1v1H2zm11 0h1v1h-1zM1 3h1v2H1zm13 0h1v2h-1zM0 5h1v6H0zm15 0h1v6h-1zM1 11h1v2H1zm13 0h1v2h-1zM2 13h1v1H2zm11 0h1v1h-1zM3 14h2v1H3zm8 0h2v1h-2zM5 15h6v1H5zM7 3h2v2H7zM6 5h4v3H6z" />
      <path d="M6 8h4v2H6zm1 2h2v3H7z" opacity="0.4" />
    </svg>
  );
}
