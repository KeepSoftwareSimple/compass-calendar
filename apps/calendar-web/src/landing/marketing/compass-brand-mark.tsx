/**
 * The pixel compass from the homepage menubar. Its one source is
 * landing/compass-mark.svg, served at /start/compass-mark.svg, which the
 * static site (compasscalendar-static) also loads, so every page shows the
 * same mark.
 */
export const COMPASS_MARK_URL = "/start/compass-mark.svg";

export function CompassBrandMark({ className }: { className?: string }) {
  return (
    <img
      className={className ?? "brand-mark"}
      src={COMPASS_MARK_URL}
      alt=""
      width={30}
      height={30}
    />
  );
}
