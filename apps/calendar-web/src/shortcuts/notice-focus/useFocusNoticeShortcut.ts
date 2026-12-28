import { FOCUS_NOTICE_LETTER } from "@core/shortcuts/binding-keycaps.constants";
import {
  findNextNoticeTarget,
  getVisibleNotices,
} from "@web/shortcuts/notice-focus/notice-focus";
import {
  isNoticeActionKeyActive,
  TIMEZONE_MISMATCH_KEEP_SHORTCUT_KEY,
} from "@web/shortcuts/notice-focus/useNoticeActionShortcut";
import { useBareLetterShortcut } from "@web/shortcuts/useBareLetterShortcut";

export { FOCUS_NOTICE_LETTER };

/**
 * Bare `f` focuses the latest notice - an action toast or banner marked with
 * `data-notice` - so its buttons are reachable without a long Tab walk.
 * Repeat presses cycle through visible notices; Tab moves within one, Enter
 * activates, Escape dismisses toasts (useEscapeToDismissToast).
 *
 * Stands down with the other bare letters: app-locked, typing, an `e`…
 * sequence armed, or event jump chips owning letters (`p` can be a jump key for
 * Friday). Also stands down while a notice owns `P` as its own action (the
 * timezone banner's Keep), so that action wins the key instead of focus
 * jumping to the notice's first button.
 */
export function useFocusNoticeShortcut() {
  useBareLetterShortcut(
    FOCUS_NOTICE_LETTER,
    () => {
      if (isNoticeActionKeyActive(TIMEZONE_MISMATCH_KEEP_SHORTCUT_KEY)) {
        return false;
      }
      const target = findNextNoticeTarget(
        getVisibleNotices(),
        document.activeElement,
      );
      if (!target) return false;
      target.focus();
      return true;
    },
    "focus-notice",
  );
}
