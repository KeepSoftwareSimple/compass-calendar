import { type ShortcutTipPart } from "@web/shortcuts/tips/shortcut-tips.data";

/** Sidebar status line while f waits for a day of the month. */
export const MONTH_DATE_JUMP_HINT_PARTS: readonly ShortcutTipPart[] = [
  "Date jump · type a day · ",
  { key: "Esc" },
  " exit",
];

/**
 * Sidebar status line for an event focused in the day agenda. One hint only:
 * opening (Enter) and Adjust dates (its own button and key) already show in
 * the agenda, so the line teaches the one move with nothing on screen.
 */
export const MONTH_MOVE_A_DAY_HINT_PARTS: readonly ShortcutTipPart[] = [
  { keys: ["Shift", "ArrowLeft", "ArrowRight"] },
  " move a day",
];
