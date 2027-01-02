import classNames from "classnames";
import { ZIndex } from "@web/common/constants/web.constants";
import { PixelPirateScouting } from "@web/components/WelcomeModal/PixelPirateScouting";
import { type EventGridImportProgress as Progress } from "@web/grid/event-grid-import-overlay";

/**
 * Stays mounted for the whole first import. Only its layout changes when the
 * first calendars land, so the pirate never blinks out and back in.
 */
export const EventGridImportProgress = ({
  progress,
}: {
  progress: Exclude<Progress, null>;
}) => {
  const isEmpty = progress === "empty";
  return (
    <div
      className={classNames(
        "pointer-events-none absolute flex items-center",
        isEmpty
          ? "inset-0 flex-col justify-center gap-3 px-4"
          : "bottom-4 left-1/2 -translate-x-1/2 gap-2 rounded-full border border-border bg-surface-raised py-1.5 pr-3 pl-2 shadow-[0_8px_24px_var(--color-shadow-default)]",
      )}
      style={{ zIndex: ZIndex.MAX }}
    >
      <div aria-hidden="true">
        <PixelPirateScouting className={isEmpty ? "h-16 w-16" : "h-6 w-6"} />
      </div>
      <p className="text-sm text-text-muted" role="status">
        {isEmpty ? "Adding your calendar…" : "Still adding your calendar…"}
      </p>
    </div>
  );
};
