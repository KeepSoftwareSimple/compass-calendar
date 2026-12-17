import { REGISTRY_RUNTIME_KEY_SOURCES } from "@core/shortcuts/app-shortcut-bindings";
import { track } from "@web/auth/posthog/track";
import {
  pointerHintActions,
  selectPointerHintVisible,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import { shouldTeachPointerHint } from "@web/shortcuts/pointer-intent/pointer-hint.teach-policy";
import { type ShortcutRegistryId } from "@web/shortcuts/shortcuts.registry";
import { viewFromPathname } from "@web/shortcuts/tips/shortcut-telemetry";
import {
  getPointerIntentSessionSnapshot,
  markClickTaughtHintShown,
} from "@web/views/Week/pointer-intent/pointer-intent.session";

export type PulseClickTaughtShortcutOptions = {
  pathname?: string;
  /** Overrides registry keycaps for the pill (e.g. Mod+digit for one field). */
  shortcutKey?: string | string[];
  /** Custom status copy; default pill uses "Next time, press" + shortcutKey. */
  message?: string;
  keys?: string[][];
};

export function pulseClickTaughtShortcut(
  shortcutId: ShortcutRegistryId,
  {
    pathname = globalThis.location?.pathname ?? "/",
    shortcutKey,
    message,
    keys,
  }: PulseClickTaughtShortcutOptions = {},
): void {
  const session = getPointerIntentSessionSnapshot();
  if (
    !shouldTeachPointerHint({
      shortcutId,
      alreadyShown: session.shownClickShortcutIds.has(shortcutId),
      hintsShownThisSession: session.hintsShownThisSession,
      pillVisible: selectPointerHintVisible(usePointerHintStore.getState()),
    })
  ) {
    return;
  }

  const registryKeys = REGISTRY_RUNTIME_KEY_SOURCES[shortcutId];
  const resolvedShortcutKey =
    shortcutKey ?? (registryKeys ? [...registryKeys] : undefined);
  if (!resolvedShortcutKey) return;

  pointerHintActions.pulse({
    source: "pointer",
    shortcutKey: resolvedShortcutKey,
    message,
    keys,
    tone: "soft",
  });
  markClickTaughtHintShown(shortcutId);
  track("pointer_hint_shown", {
    intent: "chrome-click",
    shortcut_id: shortcutId,
    view: viewFromPathname(pathname),
    source: "pointer",
  });
}
