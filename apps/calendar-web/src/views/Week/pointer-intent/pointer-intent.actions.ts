import { getPosthogClient } from "@web/auth/posthog/posthog.bootstrap";
import { track } from "@web/auth/posthog/track";
import { isEventFormOpen } from "@web/events/stores/draft.store";
import { readEventJumpCoachLearned } from "@web/shortcuts/keyboard-only/pointer-hint.storage";
import {
  pointerHintActions,
  selectPointerHintVisible,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import { hasReachedExplorerShortcutLevel } from "@web/shortcuts/level/read-browser-shortcut-level";
import { pageJumpHintActions } from "@web/shortcuts/page-jump/page-jump.store";
import { arePointerHintEnvironmentGatesClosed } from "@web/shortcuts/pointer-intent/pointer-hint.teach-policy";
import { useEventJumpStore } from "@web/shortcuts/shift-hint/event-jump.store";
import { viewFromPathname } from "@web/shortcuts/tips/shortcut-telemetry";
import { trackEmptyGridClickHintShown } from "@web/views/Week/pointer-intent/empty-grid-click-hint.telemetry";
import {
  INTENT_TEACHING,
  type IntentMessageContext,
  type PointerIntent,
  teachingKeysForIntent,
  teachingMessageForIntent,
} from "@web/views/Week/pointer-intent/pointer-intent";
import { pointerIntentKeysLookup } from "@web/views/Week/pointer-intent/pointer-intent.keys-lookup";
import {
  getPointerIntentSessionSnapshot,
  markPointerIntentHintShown,
  recordPointerIntentDetection,
} from "@web/views/Week/pointer-intent/pointer-intent.session";
import { shouldTeachPointerIntent } from "@web/views/Week/pointer-intent/pointer-intent.teach-policy";

const PAGE_JUMP_CHIP_DEMO_MS = 2000;

let pageJumpChipDemoTimer: ReturnType<typeof globalThis.setTimeout> | undefined;

function clearPageJumpChipDemoTimer(): void {
  if (pageJumpChipDemoTimer !== undefined) {
    globalThis.clearTimeout(pageJumpChipDemoTimer);
    pageJumpChipDemoTimer = undefined;
  }
}

function revealPageJumpChipsBriefly(): void {
  clearPageJumpChipDemoTimer();
  pageJumpHintActions.setHintsVisible(true);
  pageJumpChipDemoTimer = globalThis.setTimeout(() => {
    pageJumpChipDemoTimer = undefined;
    pageJumpHintActions.setHintsVisible(false);
  }, PAGE_JUMP_CHIP_DEMO_MS);
}

export function resetPageJumpChipDemoForTests(): void {
  clearPageJumpChipDemoTimer();
  pageJumpHintActions.reset();
}

/**
 * Until the user has opened a clicked event by typing its label, every event
 * click shows the interactive coach instead of the once-per-session pill.
 * Mute, permanent dismiss and app lock still apply; a pill already on screen
 * does not block it, because the coach replaces it.
 */
function shouldCoachEventJump(): boolean {
  if (readEventJumpCoachLearned()) return false;
  if (hasReachedExplorerShortcutLevel()) return false;
  if (arePointerHintEnvironmentGatesClosed()) return false;
  return useEventJumpStore.getState().pointerHintKey !== null;
}

export const pointerIntentActions = {
  notify(intent: PointerIntent, ctx: IntentMessageContext = {}): void {
    recordPointerIntentDetection(intent);
    const view = viewFromPathname(window.location.pathname);

    getPosthogClient()?.capture("pointer_intent_detected", { intent, view });

    if (intent === "card-click" && shouldCoachEventJump()) {
      pointerHintActions.showEventJumpCoach();
      track("pointer_hint_shown", {
        intent,
        shortcut_id: "edit-open",
        coach: true,
        view,
        source: "pointer",
      });
      return;
    }

    const session = getPointerIntentSessionSnapshot();
    const pillState = usePointerHintStore.getState();
    // The coach stays up until finished, so any other pointer intent replaces
    // it rather than waiting behind it.
    const pillVisible =
      selectPointerHintVisible(pillState) && !pillState.latestAttempt?.coach;
    if (!shouldTeachPointerIntent({ intent, session, pillVisible })) {
      return;
    }

    const teaching = INTENT_TEACHING[intent];
    const keys = teachingKeysForIntent(intent, pointerIntentKeysLookup);
    if (intent === "slot-click" && ctx.timeKey) {
      keys[0] = [ctx.timeKey];
    }
    if (intent === "allday-click" && ctx.dayKeycaps) {
      keys[0] = ctx.dayKeycaps;
    }
    const shortcutKey = keys[0] ?? [];
    const message = teachingMessageForIntent(intent, ctx);

    pointerHintActions.pulse({
      source: "pointer",
      shortcutKey,
      ...(message ? { message, keys } : {}),
      ...(intent === "slot-click" || intent === "allday-click"
        ? { tone: "soft" as const }
        : {}),
    });
    if (intent === "hover-hunt" && !isEventFormOpen()) {
      revealPageJumpChipsBriefly();
    }
    markPointerIntentHintShown(intent);
    trackEmptyGridClickHintShown(intent);
    track("pointer_hint_shown", {
      intent,
      shortcut_id: teaching.shortcutIds[0],
      view,
      source: "pointer",
    });
  },
};
