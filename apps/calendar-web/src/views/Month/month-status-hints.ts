import { type ShortcutTipPart } from "@web/shortcuts/tips/shortcut-tips.data";

/** Sidebar status line while f waits for a day of the month. */
export const MONTH_DATE_JUMP_HINT_PARTS: readonly ShortcutTipPart[] = [
  "Date jump · type a day · ",
  { key: "Esc" },
  " exit",
];

/**
 * Sidebar status line for the event focused in the day agenda, so Month keeps
 * every hint in the one place the sidebar shows them.
 */
export function monthAgendaHintParts({
  canAdjustDates,
  canNudge,
}: {
  canAdjustDates: boolean;
  canNudge: boolean;
}): readonly ShortcutTipPart[] {
  return [
    { key: "Enter" },
    " open details",
    ...(canAdjustDates
      ? [" · ", { keys: ["Shift", "Enter"] }, " adjust dates"]
      : []),
    ...(canNudge
      ? [
          " · ",
          { keys: ["Shift", "ArrowLeft"] },
          " ",
          { keys: ["Shift", "ArrowRight"] },
          " move a day",
        ]
      : []),
  ];
}
