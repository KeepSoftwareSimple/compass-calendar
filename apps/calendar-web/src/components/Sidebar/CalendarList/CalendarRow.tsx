import classNames from "classnames";
import { type FC, type MouseEvent } from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import { pulseClickTaughtShortcut } from "@web/shortcuts/pointer-intent/pulseClickTaughtShortcut";
import { isRealMouseClick } from "@web/shortcuts/pointer-intent/real-mouse-click";

export const calendarRowDisplayName = (
  calendar: Calendar,
  label?: string,
): string => {
  if (label) return label;
  if (!calendar.isPrimary) return calendar.name;
  const normalizedName = calendar.name.trim().toLowerCase();
  const normalizedEmail = calendar.accountEmail?.trim().toLowerCase();
  if (normalizedEmail && normalizedName === normalizedEmail) {
    return "primary";
  }
  return calendar.name;
};

export const CalendarRow: FC<{
  calendar: Calendar;
  /** This row is the one calendar shown by "only this calendar". */
  isOnly?: boolean;
  label?: string;
  onToggle: (calendar: Calendar, displayName: string) => void;
  /** This row's sidebar-wide Shift+digit key for the Only button. */
  onlyKey?: string;
  /** Omit to hide the Only button (e.g. a lone calendar). */
  onToggleOnly?: (calendar: Calendar, displayName: string) => void;
  /** Shown, and claimed in aria-keyshortcuts, only while the section has focus. */
  pickKey?: string;
  /** Shift is held: reveal the Only button with its key. */
  showOnlyKey?: boolean;
}> = ({
  calendar,
  isOnly = false,
  label,
  onlyKey,
  onToggle,
  onToggleOnly,
  pickKey,
  showOnlyKey = false,
}) => {
  // If an explicit label is provided, use it (for ungrouped rows that have no
  // account heading). Otherwise, a primary calendar's row reads "primary"
  // instead of repeating the account name already in the section heading.
  const displayName = calendarRowDisplayName(calendar, label);
  const onlyDescription = isOnly
    ? "Show all calendars"
    : "Show only this calendar";

  return (
    <li className="group flex min-w-0 items-center gap-1">
      <button
        aria-keyshortcuts={pickKey}
        aria-label={`${calendar.isVisible ? "Hide" : "Show"} ${displayName} calendar`}
        aria-pressed={calendar.isVisible}
        className="c-focus-ring flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-0.5 text-left text-text-muted text-xs hover:bg-surface-panel hover:text-text"
        onClick={(event: MouseEvent<HTMLButtonElement>) => {
          if (isRealMouseClick(event)) {
            pulseClickTaughtShortcut("focus-calendar-digit", {
              message:
                "Next time: hold {0}, press the account digit, then {1}.",
              keys: [["Mod"], ["1-9"]],
              shortcutKey: ["Mod", "1-9"],
            });
          }
          onToggle(calendar, displayName);
        }}
        type="button"
      >
        <span
          aria-hidden
          className="size-3.5 shrink-0 rounded-full border-2 transition-[background-color,border-color] motion-reduce:transition-none"
          style={{
            backgroundColor: calendar.isVisible
              ? calendar.backgroundColor
              : "transparent",
            borderColor: calendar.backgroundColor,
          }}
        />
        <span className="min-w-0 flex-1 truncate">{displayName}</span>
        {pickKey && !(showOnlyKey && onToggleOnly) ? (
          <ShortcutHint className="shrink-0">{pickKey}</ShortcutHint>
        ) : null}
      </button>
      {onToggleOnly ? (
        <TooltipWrapper
          asChild
          description={onlyDescription}
          onClick={(event) => {
            if (isRealMouseClick(event)) {
              pulseClickTaughtShortcut("focus-calendar-only", {
                message: "Next time: press {0}. Hold {1} to see every key.",
                keys: [["Shift", onlyKey ?? "1-9"], ["Shift"]],
                shortcutKey: ["Shift", "1-9"],
              });
            }
            onToggleOnly(calendar, displayName);
          }}
          shortcut={["Shift", onlyKey ?? "1-9"]}
        >
          <button
            aria-keyshortcuts={onlyKey ? `Shift+${onlyKey}` : undefined}
            aria-label={
              isOnly
                ? "Show all calendars"
                : `Show only ${displayName} calendar`
            }
            className={classNames(
              "c-focus-ring flex shrink-0 items-center gap-1 rounded px-1 py-0.5 text-text-muted text-xs hover:bg-surface-panel hover:text-text",
              !isOnly &&
                !showOnlyKey &&
                "opacity-0 focus-visible:opacity-100 group-hover:opacity-100",
            )}
            type="button"
          >
            {isOnly ? "All" : "Only"}
            {showOnlyKey && onlyKey ? (
              <ShortcutHint>{onlyKey}</ShortcutHint>
            ) : null}
          </button>
        </TooltipWrapper>
      ) : null}
    </li>
  );
};
