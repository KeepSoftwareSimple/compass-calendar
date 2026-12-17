import {
  type PointerHintGateOverrides,
  shouldTeachPointerHint,
} from "@web/shortcuts/pointer-intent/pointer-hint.teach-policy";
import {
  INTENT_TEACHING,
  type PointerIntent,
} from "@web/views/Week/pointer-intent/pointer-intent";
import { type PointerIntentSessionSnapshot } from "@web/views/Week/pointer-intent/pointer-intent.session";

export type ShouldTeachPointerIntentInput = PointerHintGateOverrides & {
  intent: PointerIntent;
  session: PointerIntentSessionSnapshot;
};

export function shouldTeachPointerIntent({
  intent,
  session,
  ...gates
}: ShouldTeachPointerIntentInput): boolean {
  return shouldTeachPointerHint({
    ...gates,
    shortcutId:
      intent === "allday-click"
        ? "create-allday"
        : INTENT_TEACHING[intent].shortcutIds[0],
    alreadyShown: session.shownIntents.has(intent),
    hintsShownThisSession: session.hintsShownThisSession,
  });
}
