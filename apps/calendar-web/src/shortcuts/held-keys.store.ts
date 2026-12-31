import { useSyncExternalStore } from "react";
import { isEditableKeyboardTarget } from "@web/common/utils/form/form.util";
import { expandModInShortcutDisplay } from "@web/shortcuts/shortcut.util";

/**
 * Keys the user is holding down right now, as keycap tokens (`Shift`, `1`,
 * `S`, `Enter`). Shortcut hints read this to light up on keydown, so the user
 * sees which shortcut they are about to trigger before they let go.
 *
 * Window capture-phase listeners install on the first subscriber. Tokens are
 * tracked per physical key (`event.code`), so `Shift+1` (`!`) still clears
 * when Shift is released first. Blur, a hidden tab, and releasing Meta (macOS
 * drops the keyup of a letter held with Cmd) clear everything. Escape cancels:
 * it drops the other held keys and lights only itself.
 */

const held = new Map<string, string[]>();
const listeners = new Set<() => void>();
let installed = false;

const notify = () => {
  for (const listener of listeners) listener();
};

const KEY_ALIASES: Record<string, string> = {
  " ": "Space",
  esc: "Escape",
  return: "Enter",
  cmd: "Meta",
  command: "Meta",
  "⌘": "Meta",
  ctrl: "Control",
  "⌃": "Control",
  "⇧": "Shift",
  option: "Alt",
  "⌥": "Alt",
  "↵": "Enter",
  "⏎": "Enter",
};

/** Canonical token for a keycap label or a `KeyboardEvent.key`. */
export function normalizeHeldKeyToken(token: string): string {
  const trimmed = token === " " ? token : token.trim();
  const alias = KEY_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;
  const expanded = expandModInShortcutDisplay(trimmed);
  return expanded.length === 1 ? expanded.toUpperCase() : expanded;
}

const tokensFor = (event: KeyboardEvent): string[] => {
  const key = typeof event.key === "string" ? event.key : "";
  const tokens = key ? [normalizeHeldKeyToken(key)] : [];
  // Shifted or layout-dependent digits (`!`, AZERTY `&`) still light `1`.
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code ?? "")?.[1];
  if (digit && !tokens.includes(digit)) tokens.push(digit);
  return tokens;
};

const slotFor = (event: KeyboardEvent) =>
  event.code || (typeof event.key === "string" ? event.key : "");

const isTyping = (event: KeyboardEvent) =>
  typeof event.key === "string" &&
  event.key.length === 1 &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.altKey &&
  isEditableKeyboardTarget(event);

const clear = () => {
  if (held.size === 0) return;
  held.clear();
  notify();
};

const onKeyDown = (event: KeyboardEvent) => {
  if (event.isComposing || isTyping(event)) return;
  const slot = slotFor(event);
  if (!slot || held.has(slot)) return;
  if (event.key === "Escape") held.clear();
  held.set(slot, tokensFor(event));
  notify();
};

const onKeyUp = (event: KeyboardEvent) => {
  if (event.key === "Meta") {
    clear();
    return;
  }
  if (held.delete(slotFor(event))) notify();
};

const onVisibilityChange = () => {
  if (document.visibilityState === "hidden") clear();
};

function install() {
  if (installed) return;
  installed = true;
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", onVisibilityChange);
}

function uninstall() {
  if (!installed) return;
  installed = false;
  window.removeEventListener("keydown", onKeyDown, true);
  window.removeEventListener("keyup", onKeyUp, true);
  window.removeEventListener("blur", clear);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  held.clear();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  install();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) uninstall();
  };
};

/** True while every key in `tokens` is held. */
export function areKeysHeld(tokens: readonly string[]): boolean {
  if (tokens.length === 0 || held.size === 0) return false;
  const down = new Set<string>();
  for (const slotTokens of held.values()) {
    for (const token of slotTokens) down.add(token);
  }
  return tokens.every((token) => down.has(normalizeHeldKeyToken(token)));
}

/**
 * Splits a keycap label into key tokens: `"⇧ C"` and `"Shift+C"` are both
 * Shift and C. Returns [] for labels that are not keys (icons, sentences).
 */
export function keyTokensFromLabel(label: string): string[] {
  const trimmed = label.trim();
  if (!trimmed || trimmed.length > 16) return [];
  if (trimmed.length === 1) return [trimmed];
  return trimmed.split(/[\s+]+/).filter(Boolean);
}

/** Re-renders only when the held state of `tokens` flips. */
export function useKeysHeld(tokens: readonly string[]): boolean {
  const key = tokens.join("\u0000");
  return useSyncExternalStore(
    subscribe,
    () => (key ? areKeysHeld(key.split("\u0000")) : false),
    () => false,
  );
}
