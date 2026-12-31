import { useEffect, useRef } from "react";
import { MEETING_PAGE_NUDGE_LETTER } from "@core/shortcuts/binding-keycaps.constants";
import { hasAnyModifier } from "@web/shortcuts/keyboard-modifiers.util";
import { cancelRelease, runOnRelease } from "@web/shortcuts/release-to-run";
import { isEventJumpActive } from "@web/shortcuts/shift-hint/event-jump.store";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";
import { isEditSequenceArmed } from "@web/shortcuts/useEditSequenceShortcut";

/** Action-toast CTA (Sign up / Sign in). Letter keys only: digits belong to
 * quick-time create (`1` = 1:00), except the series-scope toast which owns
 * 1/2 while it is visible. Same letter as the billing gate. Google
 * connection toasts use `CONNECTION_BANNER_SHORTCUT_KEY` instead so Refresh
 * and Reconnect never advertise two different letters. */
export const TOAST_PRIMARY_ACTION_KEY = "S" as const;

/** Billing gate CTA. Same letter as toast primary actions. */
export const START_TRIAL_SHORTCUT_KEY = "S" as const;

/** Google connection notice CTA (banner and toast: Reconnect / Retry /
 * Refresh). `G` matches Continue with Google on the welcome and auth
 * overlays. */
export const CONNECTION_BANNER_SHORTCUT_KEY = "G" as const;

/** Sample-events banner: `O` as in Okay. The banner has no button, so this
 * key is its only way off the screen. */
export const DEMO_EVENTS_BANNER_SHORTCUT_KEY = "O" as const;

/** Sidebar meeting-page nudge CTA. See {@link MEETING_PAGE_NUDGE_LETTER}. */
export const MEETING_PAGE_NUDGE_SHORTCUT_KEY =
  MEETING_PAGE_NUDGE_LETTER as typeof MEETING_PAGE_NUDGE_LETTER;

/** "Meeting link added" toast CTA. `L` as in Link. Bare `l` is also the
 * Life view, bound on keyup, so the handler swallows the release. */
export const COPY_LINK_SHORTCUT_KEY = "L" as const;

/** Notification permission banner CTA. `A` as in Allow. Bare `N` is
 * nav-up-next, so this banner does not claim it. */
export const NOTIFICATION_PERMISSION_BANNER_SHORTCUT_KEY = "A" as const;

/** Timezone mismatch banner: switch the pin to the device zone. */
export const TIMEZONE_MISMATCH_SWITCH_SHORTCUT_KEY = "H" as const;

/** Timezone mismatch banner: keep the pinned calendar zone. */
export const TIMEZONE_MISMATCH_KEEP_SHORTCUT_KEY = "P" as const;

export type NoticeActionKey =
  | typeof TOAST_PRIMARY_ACTION_KEY
  | typeof START_TRIAL_SHORTCUT_KEY
  | typeof CONNECTION_BANNER_SHORTCUT_KEY
  | typeof DEMO_EVENTS_BANNER_SHORTCUT_KEY
  | typeof MEETING_PAGE_NUDGE_SHORTCUT_KEY
  | typeof COPY_LINK_SHORTCUT_KEY
  | typeof NOTIFICATION_PERMISSION_BANNER_SHORTCUT_KEY
  | typeof TIMEZONE_MISMATCH_SWITCH_SHORTCUT_KEY
  | typeof TIMEZONE_MISMATCH_KEEP_SHORTCUT_KEY;

const activeNoticeActionKeys = new Set<NoticeActionKey>();

/** True while some mounted notice (banner or toast) owns this key, so a
 * bare-letter shortcut using the same letter (e.g. go-to-date's `g`) can
 * stand down and let the notice handle it instead. */
export const isNoticeActionKeyActive = (key: NoticeActionKey): boolean =>
  activeNoticeActionKeys.has(key);

const canHandleNoticeAction = (event: KeyboardEvent) =>
  !event.isComposing &&
  !hasAnyModifier(event) &&
  !isEventJumpActive() &&
  !isEditSequenceArmed();

/**
 * Runs a mounted notice CTA (banner or toast) from a bare key. Keydown lights
 * the hint and the CTA runs on release, so the user sees what they are about
 * to trigger (Escape or another key first cancels). Yields to typing,
 * app-lock, event-jump, and an armed `e`… sequence, the same stand-down as
 * toast `S` and focus-notice `p`.
 */
export function useNoticeActionShortcut(
  key: NoticeActionKey | undefined,
  onClick: () => void,
  options: { enabled?: boolean } = {},
) {
  const enabled = Boolean(key) && (options.enabled ?? true);
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;
  // Stable, so an unmount can drop a press still waiting for its release.
  const runRef = useRef(() => onClickRef.current());

  useEffect(() => {
    if (!enabled) return;
    const run = runRef.current;
    return () => cancelRelease(run);
  }, [enabled]);

  useEffect(() => {
    if (!key || !enabled) return;
    activeNoticeActionKeys.add(key);
    return () => {
      activeNoticeActionKeys.delete(key);
    };
  }, [key, enabled]);

  useAppShortcut(
    key ?? TOAST_PRIMARY_ACTION_KEY,
    (event) => {
      if (!canHandleNoticeAction(event)) return;
      runOnRelease(event, runRef.current);
    },
    {
      enabled,
      ignoreInputs: true,
      preventDefault: true,
      stopPropagation: true,
    },
  );
}
