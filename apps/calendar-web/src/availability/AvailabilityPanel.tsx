import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { type ComponentType, useEffect, useState } from "react";
import dayjs from "@core/util/date/dayjs";
import {
  availabilityActions,
  selectIsCopyingAvailability,
  selectOfferedWindows,
  selectRestorableWindows,
  selectShareTimeZone,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import {
  buildAvailabilityMessage,
  copyAvailability,
} from "@web/availability/copy-availability";
import { useOfferedTimesLink } from "@web/availability/useOfferedTimesLink";
import { reportBookingLinkCopied } from "@web/booking/booking-link-copy";
import { importOrReload } from "@web/common/utils/browser/missing-chunk-reload.util";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";
import { getTimesLabel } from "@web/common/utils/datetime/web.date.util";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import { settingsActions } from "@web/settings/settings.store";
import { useEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { useTimeTravelZone } from "@web/timezone/time-travel.store";

/**
 * Stands in for the link in the preview: the host's page address with the
 * one-time part left out. Copy makes the real link.
 */
const previewLink = (pageUrl: string) =>
  `${pageUrl.replace(/^https?:\/\//, "")}?once=…`;

const BUTTON_CLASS =
  "c-button-compact inline-flex items-center gap-2 rounded-xs px-2 py-1 text-sm";

/**
 * Sidebar body while picking times to offer: what's picked, the message as
 * it will paste, and Copy. Re-renders on zone changes so the preview stays
 * true to what Copy writes.
 *
 * Takes the event form's type scale, since it fills the same pane: text-sm
 * for what you read and act on, text-xs for hints and captions.
 */
export function AvailabilityPanel() {
  const [ShareTimeZonePicker, setShareTimeZonePicker] = useState<ComponentType<{
    calendarTimeZone: string;
  }> | null>(null);
  useEffect(() => {
    let cancelled = false;
    void importOrReload(() => import("@web/availability/ShareTimeZonePicker"))
      .then((module) => {
        if (!cancelled) {
          setShareTimeZonePicker(() => module.ShareTimeZonePicker);
        }
      })
      .catch(() => {
        // importOrReload handles hard reload on missing chunks.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const windows = useAvailabilityStore(selectOfferedWindows);
  const restorableCount = useAvailabilityStore(
    (state) => selectRestorableWindows(state).length,
  );
  const isCopying = useAvailabilityStore(selectIsCopyingAvailability);
  const timeZone = useEffectiveTimeZone();
  const shareTimeZone = useAvailabilityStore(selectShareTimeZone);
  useTimeTravelZone();
  const { canLink, checking, pageUrl, publicPageUrl, pageBlocked } =
    useOfferedTimesLink(true);
  const message = buildAvailabilityMessage(
    canLink && pageUrl ? previewLink(pageUrl) : null,
    windows,
    shareTimeZone ?? timeZone,
  );

  return (
    <section
      aria-label="Share availability"
      className="flex flex-col gap-4 text-sm"
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold text-sm text-text">Share availability</h2>
        <p className="text-text-muted text-xs leading-relaxed">
          Drag on the calendar to pick times. From the keyboard, Shift+Arrows
          places a block and Enter adds it. Undo steps back a pick.
        </p>
      </div>

      {ShareTimeZonePicker ? (
        <ShareTimeZonePicker calendarTimeZone={timeZone} />
      ) : null}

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
        <div className="flex flex-col items-center gap-2 rounded-xs border border-border border-dashed px-2 py-3 text-center text-text-muted">
          <p>No times picked yet.</p>
          {restorableCount > 0 ? (
            <button
              className={`${BUTTON_CLASS} c-button-secondary`}
              onClick={() => availabilityActions.restore()}
              type="button"
            >
              {restorableCount === 1
                ? "Bring back your last time"
                : `Bring back your last ${restorableCount} times`}
              <ShortcutKeys keys={["Mod", "Z"]} />
            </button>
          ) : null}
        </div>
      )}

      {message ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-text-muted text-xs">Message preview</h3>
          <pre className="whitespace-pre-wrap rounded-xs bg-surface-overlay p-2 font-sans text-text leading-relaxed">
            {message}
          </pre>
        </div>
      ) : null}

      {!canLink && !checking ? (
        <div className="flex flex-col gap-2 rounded-xs bg-surface-overlay p-2">
          {pageBlocked ? (
            <>
              <p className="text-text leading-relaxed">
                Guests can’t book from your meeting page right now. Check
                Meetings to see what needs attention.
              </p>
              <button
                className={`${BUTTON_CLASS} c-button-secondary self-start`}
                onClick={() => settingsActions.openSettings("booking")}
                type="button"
              >
                Manage Meetings
              </button>
            </>
          ) : publicPageUrl ? (
            <>
              <p className="text-text leading-relaxed">
                Prefer to let guests choose from your regular availability?
              </p>
              <a
                className="break-all text-text underline"
                href={publicPageUrl}
                target="_blank"
                rel="noreferrer"
              >
                {publicPageUrl}
              </a>
              <button
                className={`${BUTTON_CLASS} c-button-secondary self-start`}
                onClick={() =>
                  void copyText(publicPageUrl).then((didCopy) =>
                    reportBookingLinkCopied(didCopy, "button"),
                  )
                }
                type="button"
              >
                Copy booking link
              </button>
            </>
          ) : (
            <>
              <p className="text-text leading-relaxed">
                Want guests to pick their own time instead? Set up a free
                meeting page.
              </p>
              <button
                className={`${BUTTON_CLASS} c-button-secondary self-start`}
                onClick={() => settingsActions.openSettings("booking")}
                type="button"
              >
                Set up Meetings
              </button>
            </>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          className={`${BUTTON_CLASS} c-button-primary`}
          aria-busy={isCopying}
          disabled={windows.length === 0 || isCopying}
          onClick={() => void copyAvailability({ withLink: canLink })}
          type="button"
        >
          {isCopying ? "Copying" : "Copy message"}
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
