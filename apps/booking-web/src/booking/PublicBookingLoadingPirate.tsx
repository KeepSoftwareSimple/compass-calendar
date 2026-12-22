import { PixelPirateScouting } from "@web/components/WelcomeModal/PixelPirateScouting";

/**
 * The pixel pirate scanning with binoculars: Meet's sign that it is still
 * looking something up. Decorative; the page's status text names the wait.
 */
export function PublicBookingLoadingPirate({
  className = "size-10",
}: {
  className?: string;
}) {
  return (
    <div aria-hidden="true" className="c-welcome-step-in">
      <PixelPirateScouting className={className} />
    </div>
  );
}
