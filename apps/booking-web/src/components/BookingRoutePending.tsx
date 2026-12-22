import { PixelPirateScouting } from "@web/components/WelcomeModal/PixelPirateScouting";

/**
 * Shown while a page's code is still on its way. Sits where index.html's boot
 * pirate sits, so a slow load reads as one pirate scouting, not a blank
 * screen followed by a jump.
 */
export function BookingRoutePending() {
  return (
    <div className="fixed inset-0 m-auto size-12">
      <p className="sr-only" role="status">
        Loading
      </p>
      <div aria-hidden="true">
        <PixelPirateScouting className="size-12" />
      </div>
    </div>
  );
}
