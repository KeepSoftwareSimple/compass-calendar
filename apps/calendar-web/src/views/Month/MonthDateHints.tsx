import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { pulseClickTaughtShortcut } from "@web/shortcuts/pointer-intent/pulseClickTaughtShortcut";
import { isRealMouseClick } from "@web/shortcuts/pointer-intent/real-mouse-click";

/**
 * One quiet line in the Month header, beside the title, so the hints never
 * take a row of their own. Keyboard-only hints stay off small screens.
 */
export function MonthDateHints({
  canCreate,
  onCreateAllDay,
}: {
  canCreate: boolean;
  onCreateAllDay?: () => void;
}) {
  return (
    <div className="flex min-w-0 shrink items-center gap-4 overflow-hidden whitespace-nowrap text-text-muted text-xs">
      <span className="hidden items-center gap-1 lg:inline-flex">
        <ShortcutHint className="font-medium" variant="plain">
          Enter
        </ShortcutHint>
        <span className="sr-only">Enter: </span>
        Open day
      </span>
      {canCreate && (
        <>
          <span className="hidden items-center gap-1 xl:inline-flex">
            <ShortcutHint className="font-medium" variant="plain">
              1130
            </ShortcutHint>
            <span className="sr-only">For example, 1130: </span>
            Type a time
          </span>
          <button
            className="c-focus-ring inline-flex min-h-6 items-center gap-1 rounded px-1 hover:text-text"
            onClick={(click) => {
              onCreateAllDay?.();
              if (onCreateAllDay && isRealMouseClick(click))
                pulseClickTaughtShortcut("create-allday");
            }}
            type="button"
          >
            <span className="hidden lg:inline">
              <ShortcutHint className="font-medium" variant="plain">
                ⇧C
              </ShortcutHint>
            </span>
            <span className="sr-only">Shift+C: </span>
            Create all-day
          </button>
        </>
      )}
    </div>
  );
}
