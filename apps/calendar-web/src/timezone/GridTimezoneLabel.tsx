import { type MouseEvent, useEffect } from "react";
import { formatTimeZoneAbbreviation } from "@core/timezone/format-timezone-abbreviation";
import { useMinuteTick } from "@web/common/hooks/useMinuteTick";
import { pulseClickTaughtShortcut } from "@web/shortcuts/pointer-intent/pulseClickTaughtShortcut";
import { isRealMouseClick } from "@web/shortcuts/pointer-intent/real-mouse-click";
import {
  getPinnedTimeZone,
  refreshEffectiveTimeZoneFromBrowser,
  useEffectiveTimeZone,
} from "@web/timezone/effective-timezone.store";
import { GridTimezoneAbbrevButton } from "@web/timezone/GridTimezoneAbbrevButton";
import { SecondaryTimezoneExitHint } from "@web/timezone/SecondaryTimezoneExitHint";
import { useTimeTravelZone } from "@web/timezone/time-travel.store";
import { timezoneDialogActions } from "@web/timezone/timezone-dialog.store";

const BROWSER_ZONE_POLL_MS = 60_000;

/**
 * Week/Day grid-corner control showing the effective timezone abbreviation.
 * Both pointer and keyboard can open the second-timezone picker.
 */
export const GridTimezoneLabel = ({
  abbreviationAt,
}: {
  /** When set, abbreviations follow this instant instead of real time. */
  abbreviationAt?: Date;
} = {}) => {
  const timeZone = useEffectiveTimeZone();
  const timeTravelZone = useTimeTravelZone();
  const now = useMinuteTick();

  // There is no timezonechange event. Poll so Auto mode follows an OS change
  // without a tab blur. Refresh once on mount in Auto mode so the grid does
  // not stick to a stale browser zone captured at module load. DST
  // abbreviation flips still use `now` from the minute tick.
  useEffect(() => {
    if (getPinnedTimeZone() === null) {
      refreshEffectiveTimeZoneFromBrowser();
    }
    const id = setInterval(
      refreshEffectiveTimeZoneFromBrowser,
      BROWSER_ZONE_POLL_MS,
    );
    return () => clearInterval(id);
  }, []);

  const clock = abbreviationAt ?? now.toDate();
  const openTimeTravel = (click: MouseEvent<HTMLButtonElement>) => {
    timezoneDialogActions.open("time-travel");
    if (isRealMouseClick(click)) pulseClickTaughtShortcut("other-time-travel");
  };
  const isTraveling = timeTravelZone !== null;

  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: role="group" is set under the same isTraveling condition as the label
    <div
      aria-label={isTraveling ? "Primary and second timezone" : undefined}
      className={
        isTraveling ? "flex w-full min-w-0 items-end" : "w-full max-w-full"
      }
      role={isTraveling ? "group" : undefined}
    >
      {timeTravelZone !== null ? (
        <SecondaryTimezoneExitHint key={timeTravelZone}>
          <GridTimezoneAbbrevButton
            abbreviation={formatTimeZoneAbbreviation(timeTravelZone, clock)}
            label="Second timezone"
            onClick={openTimeTravel}
            shareColumn
          />
        </SecondaryTimezoneExitHint>
      ) : null}
      <GridTimezoneAbbrevButton
        abbreviation={formatTimeZoneAbbreviation(timeZone, clock)}
        label="Calendar timezone"
        onClick={openTimeTravel}
        shareColumn={isTraveling}
      />
    </div>
  );
};
