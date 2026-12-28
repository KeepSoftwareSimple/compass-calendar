import { useEffect, useRef, useState } from "react";
import { track } from "@web/auth/posthog/track";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";

export const MOBILE_CALENDAR_DESKTOP_NOTE =
  "Compass Calendar is designed for a computer. Open it there to plan your whole week, edit events from the keyboard, and see your month.";

export const MOBILE_CALENDAR_COPY_LINK = "Copy link for your computer";

/** The phone calendar's footer: what the computer adds, and a link to take there. */
export function MobileDesktopNote() {
  const [copied, setCopied] = useState(false);
  const resetRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetRef.current !== null) window.clearTimeout(resetRef.current);
    },
    [],
  );

  const copyLink = async () => {
    track("mobile_calendar_link_copied");
    const url = window.location.origin;
    if (!(await copyText(url))) {
      window.prompt("Copy this link and open it on a computer:", url);
      return;
    }
    setCopied(true);
    if (resetRef.current !== null) window.clearTimeout(resetRef.current);
    resetRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <footer className="flex flex-col items-start gap-2 border-border border-t pt-4 text-sm text-text-muted">
      <p>{MOBILE_CALENDAR_DESKTOP_NOTE}</p>
      <button
        className="c-focus-ring min-h-11 rounded text-text underline"
        onClick={() => void copyLink()}
        type="button"
      >
        {copied ? "Link copied" : MOBILE_CALENDAR_COPY_LINK}
      </button>
    </footer>
  );
}
