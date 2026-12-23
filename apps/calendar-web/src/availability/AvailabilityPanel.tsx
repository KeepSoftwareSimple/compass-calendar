import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import dayjs from "@core/util/date/dayjs";
import {
  availabilityActions,
  selectOfferedWindows,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import {
  buildAvailabilityMessage,
  copyAvailability,
} from "@web/availability/copy-availability";
import { getTimesLabel } from "@web/common/utils/datetime/web.date.util";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import { useEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { useTimeTravelZone } from "@web/timezone/time-travel.store";

const BUTTON_CLASS =
  "c-button-compact inline-flex items-center gap-2 rounded-xs px-2 py-1 text-s";

/**
 * Sidebar body while picking times to offer: what's picked, the message as
 * it will paste, and Copy. Re-renders on zone changes so the preview stays
 * true to what Copy writes.
 */
export function AvailabilityPanel() {
  const windows = useAvailabilityStore(selectOfferedWindows);
  const timeZone = useEffectiveTimeZone();
  useTimeTravelZone();
  const message = buildAvailabilityMessage();

  return (
    <section
      aria-label="Share availability"
      className="flex flex-col gap-4 text-xs"
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-medium text-sm text-text">Share availability</h2>
        <p className="text-text-muted leading-relaxed">
          Drag on the calendar to pick times. From the keyboard, Shift+Arrows
          places a block and Enter adds it.
        </p>
      </div>

      {windows.length > 0 ? (
        <ul aria-label="Picked times" className="flex flex-col gap-1">
          {windows.map((window, index) => {
            const day = dayjs(window.start).tz(timeZone).format("ddd, MMM D");
            const label = `${day}, ${getTimesLabel(window.start, window.end, timeZone)}`;
            return (
              <li
                className="flex items-center justify-between gap-2 rounded-xs bg-surface-overlay px-2 py-1 text-text"
                key={window.start}
              >
                <span className="min-w-0 truncate">{label}</span>
                <button
                  aria-label={`Remove ${label}`}
                  className="shrink-0 rounded-xs p-0.5 text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
                  onClick={() => availabilityActions.remove(index)}
                  type="button"
                >
                  <XIcon aria-hidden size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xs border border-border border-dashed px-2 py-3 text-center text-text-muted">
          No times picked yet.
        </p>
      )}

      {message ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-text-muted">Message preview</h3>
          <pre className="whitespace-pre-wrap rounded-xs bg-surface-overlay p-2 font-sans text-text leading-relaxed">
            {message}
          </pre>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          className={`${BUTTON_CLASS} c-button-primary`}
          disabled={windows.length === 0}
          onClick={() => void copyAvailability()}
          type="button"
        >
          Copy message
          <ShortcutKeys keys={["Mod", "Enter"]} />
        </button>
        <button
          className={`${BUTTON_CLASS} c-button-secondary`}
          onClick={availabilityActions.stop}
          type="button"
        >
          Close
          <ShortcutKeys keys="Escape" />
        </button>
      </div>
    </section>
  );
}
